import { statSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { DEFAULT_SETTINGS, type AISettings, type ServerSettings } from "../types";

// Regole di validazione delle impostazioni AI. Il server le applica sia quando
// scrive sia quando legge db.json: un valore pericoloso (salvato da una versione
// precedente, da un backup o da un'altra pagina web) non arriva mai a un processo
// o a una richiesta di rete. Niente "server-only": il file è usato anche da npm test.

export const DEFAULT_SERVER_SETTINGS: ServerSettings = (() => {
  const { hasAnthropicKey: _, ...rest } = DEFAULT_SETTINGS;
  return { ...rest, anthropicApiKey: "" };
})();

const SHELL_CHARS = /[&|;<>^`$%"!\x00-\x1f]/;
const CLAUDE_NAMES = new Set(["claude", "claude.exe", "claude.cmd"]);

/** Percorso assoluto su un disco locale: esclude i percorsi di rete (\\server\...) e i dispositivi (\\?\...). */
export function isLocalAbsolute(p: string): boolean {
  return process.platform === "win32" ? /^[a-z]:[\\/]/i.test(p) : path.isAbsolute(p);
}

/** true se è un percorso assoluto a un file esistente chiamato claude, claude.exe o claude.cmd. */
export function isClaudeExecutable(p: string): boolean {
  if (SHELL_CHARS.test(p) || !isLocalAbsolute(p)) return false;
  if (!CLAUDE_NAMES.has(path.basename(p).toLowerCase())) return false;
  try {
    return statSync(p).isFile();
  } catch {
    return false;
  }
}

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** Server LLM di casa autorizzati a mano in .env.local, es. "192.168.1.50:1234, pc-studio:11434". */
export function parseAllowedHosts(raw: string | undefined): string[] {
  return (raw ?? "")
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter((h) => /^([a-z0-9.-]+|\[[0-9a-f:]+\]):\d{1,5}$/.test(h));
}

/** URL normalizzato se punta a questo PC o a un host autorizzato, altrimenti null. */
export function safeLocalUrl(value: string, allowedHosts: string[] = []): string | null {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (url.username || url.password || url.search || url.hash) return null;
  const port = url.port || (url.protocol === "https:" ? "443" : "80");
  if (!LOOPBACK.has(url.hostname) && !allowedHosts.includes(`${url.hostname}:${port}`)) return null;
  return `${url.origin}${url.pathname}`.replace(/\/+$/, "");
}

// Il nome del modello finisce tra gli argomenti della CLI: niente spazi, virgolette o trattino iniziale.
const modelName = z
  .string()
  .trim()
  .regex(/^[a-z0-9][a-z0-9._:@/[\]-]{0,119}$/i);

const num = (min: number, max: number) => z.number().transform((n) => Math.min(max, Math.max(min, n)));

export interface SettingsCheck {
  settings: ServerSettings;
  /** Valori rifiutati e sostituiti, da mostrare all'utente */
  warnings: string[];
}

/** Restituisce impostazioni sempre valide: ogni campo non ammesso torna al default. */
export function sanitizeSettings(
  raw: unknown,
  allowedHosts: string[] = parseAllowedHosts(process.env.LOCAL_LLM_ALLOWED_HOSTS),
): SettingsCheck {
  const input = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const d = DEFAULT_SERVER_SETTINGS;
  const warnings: string[] = [];

  /** Campo assente: default senza avviso. Campo non valido: default con avviso. */
  const pick = <T>(key: keyof ServerSettings, schema: z.ZodType<T, unknown>, warning: string): T => {
    const value = input[key];
    if (value === undefined || value === null || value === "") return d[key] as T;
    const r = schema.safeParse(value);
    if (r.success) return r.data;
    warnings.push(warning);
    return d[key] as T;
  };

  /** Numero intero: fuori dai limiti viene portato al limite più vicino, con avviso. */
  const int = (key: "maxTokens" | "maxContextChars", min: number, max: number, label: string): number => {
    const value = Math.round(pick(key, num(min, max), `${label}: valore non valido, uso ${d[key]}.`));
    const given = input[key];
    if (typeof given === "number" && (given < min || given > max)) {
      warnings.push(`${label}: portato a ${value} (ammessi da ${min} a ${max}).`);
    }
    return value;
  };

  const settings: ServerSettings = {
    provider: pick(
      "provider",
      z.enum(["local", "claude-code", "anthropic", "off"]),
      "Provider non riconosciuto: uso il server locale.",
    ),
    localBaseUrl: pick(
      "localBaseUrl",
      z
        .string()
        .refine((v) => safeLocalUrl(v, allowedHosts) !== null)
        .transform((v) => safeLocalUrl(v, allowedHosts) ?? d.localBaseUrl),
      "URL del server locale non ammesso: deve puntare a questo PC (localhost o 127.0.0.1). " +
        "Per un altro PC di casa aggiungi il suo indirizzo a LOCAL_LLM_ALLOWED_HOSTS in .env.local e riavvia. " +
        `Uso ${d.localBaseUrl}.`,
    ),
    localModel: pick(
      "localModel",
      z
        .string()
        .trim()
        .max(300)
        .regex(/^[^\x00-\x1f]*$/),
      "Nome del modello locale non valido: uso il primo disponibile.",
    ),
    claudeCodePath: pick(
      "claudeCodePath",
      z
        .string()
        .trim()
        .refine((p) => p === "claude" || isClaudeExecutable(p)),
      'Comando CLI non ammesso: serve "claude" oppure il percorso completo di un file esistente chiamato claude, claude.exe o claude.cmd. Uso "claude".',
    ),
    claudeCodeModel: pick("claudeCodeModel", modelName, `Nome del modello Claude non valido: uso ${d.claudeCodeModel}.`),
    anthropicApiKey: pick(
      "anthropicApiKey",
      z
        .string()
        .trim()
        .max(500)
        .regex(/^[\x21-\x7e]+$/),
      "API key non valida: non è stata salvata.",
    ),
    anthropicModel: pick("anthropicModel", modelName, `Nome del modello Anthropic non valido: uso ${d.anthropicModel}.`),
    temperature: pick("temperature", num(0, 1), `Temperatura non valida: uso ${d.temperature}.`),
    maxTokens: int("maxTokens", 256, 64_000, "Max token risposta"),
    maxContextChars: int("maxContextChars", 1_000, 400_000, "Max caratteri di materiale"),
  };
  return { settings, warnings };
}

/**
 * Impostazioni in arrivo dal client (salvataggio o autosave). Per la chiave:
 * assente o vuota = resta quella salvata, null = cancellala, testo = sostituiscila.
 */
export function mergeClientSettings(raw: unknown, current: ServerSettings, allowedHosts?: string[]): SettingsCheck {
  const checked = sanitizeSettings(raw, allowedHosts);
  const key = (raw as { anthropicApiKey?: unknown } | null | undefined)?.anthropicApiKey;
  checked.settings.anthropicApiKey = key === null ? "" : checked.settings.anthropicApiKey || current.anthropicApiKey;
  return checked;
}

/** Import di un backup: chiave, comando CLI e URL del file vengono ignorati, restano quelli attuali. */
export function mergeImportedSettings(raw: unknown, current: ServerSettings, allowedHosts?: string[]): SettingsCheck {
  return sanitizeSettings(
    {
      ...current,
      ...(raw && typeof raw === "object" ? raw : {}),
      anthropicApiKey: current.anthropicApiKey,
      claudeCodePath: current.claudeCodePath,
      localBaseUrl: current.localBaseUrl,
    },
    allowedHosts,
  );
}

/** Versione per il browser: la chiave è sostituita da un booleano. */
export function publicSettings(s: ServerSettings): AISettings {
  const { anthropicApiKey, ...rest } = s;
  return { ...rest, hasAnthropicKey: !!anthropicApiKey };
}
