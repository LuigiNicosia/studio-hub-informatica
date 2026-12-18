import "server-only";
import { spawn, type ChildProcessWithoutNullStreams } from "child_process";
import { promises as fs } from "fs";
import os from "os";
import path from "path";
import { randomUUID } from "crypto";
import type { ServerSettings } from "../types";
import { AIError, type ChatMessage } from "./errors";
import { isClaudeExecutable, isLocalAbsolute } from "./settingsRules";

const CALL_TIMEOUT_MS = 10 * 60_000;

function childEnv(): NodeJS.ProcessEnv {
  const env = { ...process.env };
  delete env.ANTHROPIC_API_KEY;
  delete env.ANTHROPIC_AUTH_TOKEN;
  delete env.CLAUDECODE;
  delete env.CLAUDE_CODE_ENTRYPOINT;
  return env;
}

interface RunResult {
  stdout: string;
  stderr: string;
  code: number | null;
}

const IS_WINDOWS = process.platform === "win32";

function system32(name: string): string {
  return path.join(process.env.SystemRoot ?? "C:\\Windows", "System32", name);
}

function resolveExecutable(configured: string): string | null {
  if (configured !== "claude") {
    if (!isClaudeExecutable(configured)) return null;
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

function quoteForCmd(arg: string): string {
  if (/["%\r\n\0]/.test(arg)) throw new AIError("config", "Argomento non ammesso per Claude Code.");
  return `"${arg}"`;
}

function spawnClaude(file: string, args: string[]): ChildProcessWithoutNullStreams {
  const options = {
    cwd: os.tmpdir(),
    env: childEnv(),
    windowsHide: true,
  };
  if (!IS_WINDOWS || !file.toLowerCase().endsWith(".cmd")) return spawn(file, args, options);
  const line = [file, ...args].map(quoteForCmd).join(" ");
  return spawn(system32("cmd.exe"), ["/d", "/v:off", "/s", "/c", `"${line}"`], { ...options, windowsVerbatimArguments: true });
}

function stop(child: ChildProcessWithoutNullStreams) {
  if (!IS_WINDOWS || !child.pid) {
    child.kill();
    return;
  }
  spawn(system32("taskkill.exe"), ["/pid", String(child.pid), "/t", "/f"], { windowsHide: true, stdio: "ignore" }).on("error", () => child.kill());
}

function runOnce(file: string, args: string[], stdin: string | null, timeoutMs: number, cancel?: AbortSignal): Promise<RunResult> {
  return new Promise((resolve, reject) => {
    if (cancel?.aborted) return reject(new AIError("aborted", "Richiesta annullata."));
    const child = spawnClaude(file, args);
    let stdout = "";
    let stderr = "";
    let settled = false;
    const finish = (done: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      cancel?.removeEventListener("abort", onCancel);
      done();
    };
    const abort = (error: AIError) =>
      finish(() => {
        stop(child);
        reject(error);
      });
    const onCancel = () => abort(new AIError("aborted", "Richiesta annullata."));
    const timer = setTimeout(
      () => abort(new AIError("timeout", `Claude Code non ha risposto entro ${Math.round(timeoutMs / 1000)}s`)),
      timeoutMs,
    );
    cancel?.addEventListener("abort", onCancel);

    child.stdout.on("data", (d: Buffer) => (stdout += d.toString("utf8")));
    child.stderr.on("data", (d: Buffer) => (stderr += d.toString("utf8")));
    child.on("error", (err) => finish(() => reject(err)));
    child.on("close", (code) => finish(() => resolve({ stdout, stderr, code })));
    child.stdin.on("error", () => {});
    if (stdin !== null) child.stdin.end(stdin, "utf8");
    else child.stdin.end();
  });
}

async function runClaude(
  s: ServerSettings,
  args: string[],
  stdin: string | null,
  timeoutMs: number,
  cancel?: AbortSignal,
): Promise<RunResult> {
  const file = resolveExecutable(s.claudeCodePath);
  if (!file) {
    throw new AIError(
      "offline",
      `CLI di Claude Code non trovata ("${s.claudeCodePath}"). Installala e verifica che il comando sia nel PATH, oppure indica il percorso completo nelle Impostazioni.`,
    );
  }
  try {
    return await runOnce(file, args, stdin, timeoutMs, cancel);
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

export async function chatClaudeCode(s: ServerSettings, messages: ChatMessage[], cancel?: AbortSignal): Promise<string> {
  const { system, prompt } = toPrompt(messages);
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
    "",
    "--no-session-persistence",
    "--strict-mcp-config",
  ];
  try {
    const { stdout, stderr, code } = await runClaude(s, args, prompt, CALL_TIMEOUT_MS, cancel);
    let parsed: CliResult | null = null;
    try {
      parsed = JSON.parse(stdout.trim()) as CliResult;
    } catch {}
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

let authCache: { key: string; at: number; value: ClaudeCodeAuth } | null = null;
const AUTH_TTL_MS = 2 * 60_000;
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
