import "server-only";
import { spawn, type ChildProcessWithoutNullStreams } from "child_process";
import { promises as fs } from "fs";
import os from "os";
import path from "path";
import { randomUUID } from "crypto";
import type { ServerSettings } from "../types";
import { AIError, type ChatMessage } from "./errors";
import { isClaudeExecutable, isLocalAbsolute } from "./settingsRules";

// Provider "Claude (abbonamento)": invece di chiamare l'API, esegue la CLI di
// Claude Code in modalità non interattiva (`claude -p`). La CLI usa il login
// claude.ai dell'utente, quindi le richieste rientrano nei limiti del piano
// Pro/Max e non servono API key.

const CALL_TIMEOUT_MS = 10 * 60_000;

/** Ambiente del processo figlio: senza variabili che forzerebbero la fatturazione API. */
function childEnv(): NodeJS.ProcessEnv {
  const env = { ...process.env };
  delete env.ANTHROPIC_API_KEY;
  delete env.ANTHROPIC_AUTH_TOKEN;
  delete env.CLAUDECODE; // se l'app è avviata da dentro una sessione di Claude Code
  delete env.CLAUDE_CODE_ENTRYPOINT;
  return env;
}

interface RunResult {
  stdout: string;
  stderr: string;
  code: number | null;
}

const IS_WINDOWS = process.platform === "win32";

/** Programma di sistema, con percorso completo: non dipende dal PATH né dalla cartella corrente. */
function system32(name: string): string {
  return path.join(process.env.SystemRoot ?? "C:\\Windows", "System32", name);
}

/**
 * Trova l'eseguibile della CLI. "claude" viene cercato nel PATH: su Windows prima
 * claude.exe (installer nativo), poi claude.cmd (npm). Si guardano solo cartelle
 * assolute, mai quella corrente.
 */
function resolveExecutable(configured: string): string | null {
  if (configured !== "claude") {
    if (!isClaudeExecutable(configured)) return null;
    // npm installa anche uno script "claude" senza estensione, che Windows non sa avviare
    if (IS_WINDOWS && !path.extname(configured)) {
      return [".exe", ".cmd"].map((ext) => configured + ext).find(isClaudeExecutable) ?? null;
    }
    return configured;
  }
  const dirs = (process.env.PATH ?? "")
    .split(path.delimiter)
    .map((d) => d.trim().replace(/^"(.*)"$/, "$1"))
    .filter(isLocalAbsolute);
  for (const name of IS_WINDOWS ? ["claude.exe", "claude.cmd"] : ["claude"]) {
    const found = dirs.map((d) => path.join(/*turbopackIgnore: true*/ d, name)).find(isClaudeExecutable);
    if (found) return found;
  }
  return null;
}

/** Argomento tra virgolette per cmd.exe: lì dentro restano speciali solo questi caratteri, che rifiutiamo. */
function quoteForCmd(arg: string): string {
  if (/["%\r\n\0]/.test(arg)) throw new AIError("config", "Argomento non ammesso per Claude Code.");
  return `"${arg}"`;
}

/**
 * Avvia la CLI senza shell. Solo gli shim .cmd hanno bisogno di cmd.exe: riceve il
 * percorso già validato e argomenti scelti da noi (il testo libero passa da stdin).
 */
function spawnClaude(file: string, args: string[]): ChildProcessWithoutNullStreams {
  const options = {
    cwd: os.tmpdir(), // fuori dal progetto: niente CLAUDE.md o impostazioni di progetto
    env: childEnv(),
    windowsHide: true,
  };
  if (!IS_WINDOWS || !file.toLowerCase().endsWith(".cmd")) return spawn(file, args, options);
  const line = [file, ...args].map(quoteForCmd).join(" ");
  return spawn(system32("cmd.exe"), ["/d", "/v:off", "/s", "/c", `"${line}"`], { ...options, windowsVerbatimArguments: true });
}

/** Ferma la CLI. Su Windows kill() chiuderebbe solo cmd.exe, lasciando attivo il processo vero. */
function stop(child: ChildProcessWithoutNullStreams) {
  if (!IS_WINDOWS || !child.pid) {
    child.kill();
    return;
  }
  spawn(system32("taskkill.exe"), ["/pid", String(child.pid), "/t", "/f"], { windowsHide: true, stdio: "ignore" }).on("error", () => child.kill());
}

function runOnce(file: string, args: string[], stdin: string | null, timeoutMs: number): Promise<RunResult> {
  return new Promise((resolve, reject) => {
    const child = spawnClaude(file, args);
    let stdout = "";
    let stderr = "";
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      stop(child);
      reject(new AIError("timeout", `Claude Code non ha risposto entro ${Math.round(timeoutMs / 1000)}s`));
    }, timeoutMs);

    child.stdout.on("data", (d: Buffer) => (stdout += d.toString("utf8")));
    child.stderr.on("data", (d: Buffer) => (stderr += d.toString("utf8")));
    child.on("error", (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(err);
    });
    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ stdout, stderr, code });
    });
    child.stdin.on("error", () => {}); // processo già terminato: l'esito arriva da "close"
    if (stdin !== null) child.stdin.end(stdin, "utf8");
    else child.stdin.end();
  });
}

async function runClaude(s: ServerSettings, args: string[], stdin: string | null, timeoutMs: number): Promise<RunResult> {
  const file = resolveExecutable(s.claudeCodePath);
  if (!file) {
    throw new AIError(
      "offline",
      `CLI di Claude Code non trovata ("${s.claudeCodePath}"). Installala e verifica che il comando sia nel PATH, oppure indica il percorso completo nelle Impostazioni.`,
    );
  }
  try {
    return await runOnce(file, args, stdin, timeoutMs);
  } catch (err) {
    if (err instanceof AIError) throw err;
    throw new AIError("offline", `Impossibile avviare Claude Code: ${(err as Error).message}`);
  }
}

function toPrompt(messages: ChatMessage[]): { system: string; prompt: string } {
  const system = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
  const convo = messages.filter((m) => m.role !== "system");
  const prompt =
    convo.length === 1
      ? convo[0].content
      : convo.map((m) => `${m.role === "user" ? "UTENTE" : "ASSISTENTE"}:\n${m.content}`).join("\n\n");
  return { system, prompt };
}

interface CliResult {
  type?: string;
  subtype?: string;
  is_error?: boolean;
  result?: string;
}

export async function chatClaudeCode(s: ServerSettings, messages: ChatMessage[]): Promise<string> {
  const { system, prompt } = toPrompt(messages);
  // Il system prompt passa da un file temporaneo: evita problemi di quoting e di lunghezza della riga di comando.
  const sysFile = path.join(os.tmpdir(), `studio-hub-sys-${randomUUID()}.txt`);
  await fs.writeFile(sysFile, system || "Sei un assistente utile.", "utf8");
  const args = [
    "-p",
    "--output-format",
    "json",
    "--model",
    s.claudeCodeModel,
    "--system-prompt-file",
    sysFile,
    "--tools",
    "", // nessuno strumento: Claude risponde soltanto, non legge né modifica file
    "--no-session-persistence",
    "--strict-mcp-config",
  ];
  try {
    const { stdout, stderr, code } = await runClaude(s, args, prompt, CALL_TIMEOUT_MS);
    let parsed: CliResult | null = null;
    try {
      parsed = JSON.parse(stdout.trim()) as CliResult;
    } catch {
      /* output non JSON: gestito sotto */
    }
    if (!parsed) {
      const detail = (stderr || stdout).trim().slice(0, 100);
      if (/log ?in|not logged|authenticat/i.test(detail)) {
        throw new AIError("config", `Claude Code non è autenticato: esegui "claude" e poi /login. (${detail})`);
      }
      throw new AIError("upstream", `Claude Code è terminato con codice ${code}: ${detail || "nessun output"}`);
    }
    if (parsed.is_error || parsed.subtype !== "success") {
      const msg = (parsed.result ?? parsed.subtype ?? "errore sconosciuto").slice(0, 100);
      if (/limit|quota|usage/i.test(msg)) {
        throw new AIError("upstream", `Limite di utilizzo dell'abbonamento raggiunto: ${msg}`);
      }
      throw new AIError("upstream", `Claude Code: ${msg}`);
    }
    return (parsed.result ?? "").trim();
  } finally {
    await fs.unlink(sysFile).catch(() => {});
  }
}

export interface ClaudeCodeAuth {
  loggedIn: boolean;
  authMethod?: string;
  subscriptionType?: string;
}

// `claude auth status` costa circa un secondo: il risultato viene tenuto in cache.
let authCache: { key: string; at: number; value: ClaudeCodeAuth } | null = null;
const AUTH_TTL_MS = 2 * 60_000;
/** Controllo in corso: più richieste di stato insieme avviano un solo processo. */
let authPending: { key: string; value: Promise<ClaudeCodeAuth> } | null = null;

export async function claudeCodeAuthStatus(s: ServerSettings): Promise<ClaudeCodeAuth> {
  const key = s.claudeCodePath;
  if (authCache && authCache.key === key && Date.now() - authCache.at < AUTH_TTL_MS) return authCache.value;
  if (authPending?.key === key) return authPending.value;
  const pending = { key, value: fetchAuthStatus(s, key) };
  authPending = pending;
  try {
    return await pending.value;
  } finally {
    if (authPending === pending) authPending = null;
  }
}

async function fetchAuthStatus(s: ServerSettings, key: string): Promise<ClaudeCodeAuth> {
  const { stdout, stderr } = await runClaude(s, ["auth", "status"], null, 20_000);
  let value: ClaudeCodeAuth;
  try {
    const j = JSON.parse(stdout.trim()) as ClaudeCodeAuth;
    value = { loggedIn: !!j.loggedIn, authMethod: j.authMethod, subscriptionType: j.subscriptionType };
  } catch {
    throw new AIError("upstream", `Risposta inattesa da "claude auth status": ${(stderr || stdout).trim().slice(0, 100)}`);
  }
  authCache = { key, at: Date.now(), value };
  return value;
}
