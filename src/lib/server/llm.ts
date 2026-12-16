import "server-only";
import type { ServerSettings } from "../types";
import { readDb } from "./db";
import { AIError, type ChatMessage } from "./errors";
import { chatClaudeCode, claudeCodeAuthStatus } from "./claudeCode";
import { DEFAULT_SERVER_SETTINGS, sanitizeSettings } from "./settingsRules";

// Adapter LLM lato server. Le impostazioni vengono lette da db.json e .env.local,
// mai dalla richiesta: chi chiama l'API non può scegliere il comando da eseguire
// né l'indirizzo da contattare. Passare dal server evita anche i problemi di CORS
// con i server locali e tiene la API key fuori dal browser.

export { AIError, type AIErrorCode, type ChatMessage } from "./errors";

/** Impostazioni salvate; dove è rimasto il valore predefinito vale .env.local. Tutto validato. */
export async function loadAISettings(): Promise<ServerSettings> {
  const s = { ...(await readDb()).settings };
  const env = process.env;
  const d = DEFAULT_SERVER_SETTINGS;
  if (s.claudeCodePath === d.claudeCodePath && env.CLAUDE_CODE_PATH) s.claudeCodePath = env.CLAUDE_CODE_PATH;
  if (s.localBaseUrl === d.localBaseUrl && env.LOCAL_LLM_BASE_URL) s.localBaseUrl = env.LOCAL_LLM_BASE_URL;
  if (!s.localModel && env.LOCAL_LLM_MODEL) s.localModel = env.LOCAL_LLM_MODEL;
  if (!s.anthropicApiKey && env.ANTHROPIC_API_KEY) s.anthropicApiKey = env.ANTHROPIC_API_KEY;
  if (s.anthropicModel === d.anthropicModel && env.ANTHROPIC_MODEL) s.anthropicModel = env.ANTHROPIC_MODEL;
  const { settings, warnings } = sanitizeSettings(s);
  if (warnings.length) console.warn("[.env.local]", warnings.join(" "));
  return settings;
}

/** Dettaglio di un errore esterno: al client arrivano al massimo 100 caratteri. */
async function errorDetail(res: Response): Promise<string> {
  const body = await res.text().catch(() => "");
  let detail = body;
  try {
    const j = JSON.parse(body) as { error?: { message?: string } | string };
    detail = String((typeof j.error === "string" ? j.error : j.error?.message) ?? body);
  } catch {
    /* risposta non JSON */
  }
  return detail.replace(/\s+/g, " ").trim().slice(0, 100);
}

async function fetchWithTimeout(url: string, init: RequestInit, ms: number): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    // Nessun redirect: un server locale non deve poterci rimandare verso altri indirizzi
    return await fetch(url, { ...init, signal: ctrl.signal, redirect: "error" });
  } catch (err) {
    if ((err as Error).name === "AbortError") {
      throw new AIError("timeout", `Nessuna risposta da ${url} entro ${Math.round(ms / 1000)}s`);
    }
    throw new AIError("offline", `Impossibile contattare ${url}: ${(err as Error).message}`);
  } finally {
    clearTimeout(timer);
  }
}

// ---------- Provider locale (API compatibile OpenAI) ----------

export async function listLocalModels(s: ServerSettings, timeoutMs = 4000): Promise<string[]> {
  const res = await fetchWithTimeout(`${s.localBaseUrl}/models`, { method: "GET" }, timeoutMs);
  if (!res.ok) throw new AIError("upstream", `Il server locale ha risposto ${res.status}`);
  const data = (await res.json()) as { data?: { id: string }[] };
  return (data.data ?? []).map((m) => m.id);
}

async function chatLocal(s: ServerSettings, messages: ChatMessage[]): Promise<string> {
  let model = s.localModel;
  if (!model) {
    const models = await listLocalModels(s);
    model = models[0];
    if (!model) throw new AIError("config", "Il server locale non espone alcun modello caricato.");
  }
  const res = await fetchWithTimeout(
    `${s.localBaseUrl}/chat/completions`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages,
        temperature: s.temperature,
        max_tokens: s.maxTokens,
        stream: false,
      }),
    },
    10 * 60_000, // i modelli locali possono essere lenti
  );
  if (!res.ok) {
    throw new AIError("upstream", `Server locale: HTTP ${res.status} ${await errorDetail(res)}`);
  }
  const data = (await res.json()) as {
    choices?: { message?: { content?: string; reasoning_content?: string } }[];
  };
  const content = data.choices?.[0]?.message?.content ?? "";
  // Alcuni modelli "reasoning" includono il ragionamento nel contenuto: lo rimuoviamo.
  return content.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
}

// ---------- Provider Anthropic (opzionale) ----------

async function chatAnthropic(s: ServerSettings, messages: ChatMessage[]): Promise<string> {
  if (!s.anthropicApiKey) {
    throw new AIError("config", "Nessuna API key Anthropic: impostala nelle Impostazioni o in .env.local.");
  }
  const system = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
  const convo = messages
    .filter((m) => m.role !== "system")
    .map((m) => ({ role: m.role, content: m.content }));
  const res = await fetchWithTimeout(
    "https://api.anthropic.com/v1/messages",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": s.anthropicApiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: s.anthropicModel,
        max_tokens: s.maxTokens,
        temperature: s.temperature,
        system: system || undefined,
        messages: convo,
      }),
    },
    5 * 60_000,
  );
  if (!res.ok) {
    throw new AIError("upstream", `Anthropic: HTTP ${res.status} ${await errorDetail(res)}`);
  }
  const data = (await res.json()) as { content?: { type: string; text?: string }[] };
  return (data.content ?? [])
    .filter((b) => b.type === "text")
    .map((b) => b.text ?? "")
    .join("")
    .trim();
}

export async function chat(settings: ServerSettings, messages: ChatMessage[]): Promise<string> {
  switch (settings.provider) {
    case "off":
      throw new AIError("disabled", "Il motore AI è disattivato nelle impostazioni.");
    case "anthropic":
      return chatAnthropic(settings, messages);
    case "claude-code":
      return chatClaudeCode(settings, messages);
    case "local":
    default:
      return chatLocal(settings, messages);
  }
}

export interface AIStatus {
  online: boolean;
  provider: ServerSettings["provider"];
  model?: string;
  models?: string[];
  message: string;
}

export async function checkStatus(s: ServerSettings): Promise<AIStatus> {
  if (s.provider === "off") {
    return { online: false, provider: "off", message: "Motore AI disattivato (modalità offline)." };
  }
  if (s.provider === "anthropic") {
    return s.anthropicApiKey
      ? { online: true, provider: "anthropic", model: s.anthropicModel, message: `Anthropic · ${s.anthropicModel}` }
      : { online: false, provider: "anthropic", message: "API key Anthropic mancante." };
  }
  if (s.provider === "claude-code") {
    const model = s.claudeCodeModel || "sonnet";
    try {
      const auth = await claudeCodeAuthStatus(s);
      if (!auth.loggedIn) {
        return { online: false, provider: "claude-code", message: 'Claude Code non è autenticato: esegui "claude" e poi /login.' };
      }
      if (auth.authMethod !== "claude.ai") {
        return {
          online: true,
          provider: "claude-code",
          model,
          message: `Claude Code · ${model} — attenzione: login tramite ${auth.authMethod ?? "API"}, non tramite abbonamento (costi a consumo).`,
        };
      }
      const plan = auth.subscriptionType ? auth.subscriptionType.charAt(0).toUpperCase() + auth.subscriptionType.slice(1) : "abbonamento";
      return { online: true, provider: "claude-code", model, message: `Claude ${plan} · ${model}` };
    } catch (err) {
      return { online: false, provider: "claude-code", message: (err as Error).message };
    }
  }
  try {
    const models = await listLocalModels(s, 2500);
    if (!models.length) {
      return { online: false, provider: "local", models, message: "Server locale attivo ma nessun modello caricato." };
    }
    const model = s.localModel && models.includes(s.localModel) ? s.localModel : s.localModel || models[0];
    return { online: true, provider: "local", model, models, message: `Locale · ${model}` };
  } catch (err) {
    return {
      online: false,
      provider: "local",
      message: `Server LLM locale non raggiungibile su ${s.localBaseUrl}. ${(err as Error).message}`,
    };
  }
}
