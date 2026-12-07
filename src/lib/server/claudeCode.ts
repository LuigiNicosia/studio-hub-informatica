import "server-only";
import { spawn } from "child_process";
import { promises as fs } from "fs";
import os from "os";
import path from "path";
import { randomUUID } from "crypto";
import type { AISettings } from "../types";
import { AIError, type ChatMessage } from "./errors";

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

function runOnce(command: string, args: string[], stdin: string | null, timeoutMs: number, useShell: boolean): Promise<RunResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: os.tmpdir(), // fuori dal progetto: niente CLAUDE.md o impostazioni di progetto
      env: childEnv(),
      shell: useShell,
      windowsHide: true,
    });
    let stdout = "";
    let stderr = "";
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill();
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
    if (stdin !== null) child.stdin.end(stdin, "utf8");
    else child.stdin.end();
  });
}

/** Esegue la CLI; su Windows riprova con la shell se il comando è uno shim .cmd (installazione via npm). */
async function runClaude(s: AISettings, args: string[], stdin: string | null, timeoutMs: number): Promise<RunResult> {
  const command = s.claudeCodePath.trim() || "claude";
  try {
    return await runOnce(command, args, stdin, timeoutMs, false);
  } catch (err) {
    const e = err as NodeJS.ErrnoException;
    if (e.code === "ENOENT" && process.platform === "win32") {
      let viaShell: RunResult | null = null;
      try {
        // Con la shell gli argomenti vanno quotati; i nostri sono semplici (niente testo libero).
        const quoted = args.map((a) => (a === "" ? '""' : /[\s"]/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a));
        viaShell = await runOnce(command, quoted, stdin, timeoutMs, true);
      } catch {
        /* cade nell'errore sotto */
      }
      // cmd.exe: comando inesistente => codice 9009 o messaggio "non è riconosciuto / is not recognized"
      const notFound =
        !!viaShell && viaShell.code !== 0 && (viaShell.code === 9009 || /riconosciuto|not recognized/i.test(viaShell.stderr));
      if (viaShell && !notFound) return viaShell;
    }
    if (e instanceof AIError) throw e;
    if (e.code === "ENOENT") {
      throw new AIError(
        "offline",
        `CLI di Claude Code non trovata ("${command}"). Installala e verifica che il comando sia nel PATH, oppure indica il percorso completo nelle Impostazioni.`,
      );
    }
    throw new AIError("offline", `Impossibile avviare Claude Code: ${e.message}`);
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

export async function chatClaudeCode(s: AISettings, messages: ChatMessage[]): Promise<string> {
  const { system, prompt } = toPrompt(messages);
  // Il system prompt passa da un file temporaneo: evita problemi di quoting e di lunghezza della riga di comando.
  const sysFile = path.join(os.tmpdir(), `studio-hub-sys-${randomUUID()}.txt`);
  await fs.writeFile(sysFile, system || "Sei un assistente utile.", "utf8");
  const args = [
    "-p",
    "--output-format",
    "json",
    "--model",
    s.claudeCodeModel.trim() || "sonnet",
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
      const detail = (stderr || stdout).trim().slice(0, 400);
      if (/log ?in|not logged|authenticat/i.test(detail)) {
        throw new AIError("config", `Claude Code non è autenticato: esegui "claude" e poi /login. (${detail})`);
      }
      throw new AIError("upstream", `Claude Code è terminato con codice ${code}: ${detail || "nessun output"}`);
    }
    if (parsed.is_error || parsed.subtype !== "success") {
      const msg = parsed.result ?? parsed.subtype ?? "errore sconosciuto";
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

export async function claudeCodeAuthStatus(s: AISettings): Promise<ClaudeCodeAuth> {
  const key = s.claudeCodePath;
  if (authCache && authCache.key === key && Date.now() - authCache.at < AUTH_TTL_MS) return authCache.value;
  const { stdout, stderr } = await runClaude(s, ["auth", "status"], null, 20_000);
  let value: ClaudeCodeAuth;
  try {
    const j = JSON.parse(stdout.trim()) as ClaudeCodeAuth;
    value = { loggedIn: !!j.loggedIn, authMethod: j.authMethod, subscriptionType: j.subscriptionType };
  } catch {
    throw new AIError("upstream", `Risposta inattesa da "claude auth status": ${(stderr || stdout).trim().slice(0, 200)}`);
  }
  authCache = { key, at: Date.now(), value };
  return value;
}
