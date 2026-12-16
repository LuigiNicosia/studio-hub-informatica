"use client";

import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { CheckCircle2, Cloud, Download, HardDrive, PlugZap, PowerOff, Sparkles, Timer, Upload, XCircle } from "lucide-react";
import { WEEKDAY_NAMES } from "@/lib/dates";
import ThemeToggle from "@/components/ThemeToggle";
import { useStore, type AIStatusState } from "@/lib/store";
import { callAI } from "@/lib/ai/client";
import type { AIProvider, AISettings } from "@/lib/types";
import { seedSubjects } from "@/lib/seed";
import { Button, Card, ErrorBox } from "@/components/ui";

const input = "w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm outline-none focus:border-indigo-500";

const PROVIDERS: { value: AIProvider; title: string; desc: string; Icon: typeof HardDrive }[] = [
  { value: "local", title: "Server locale", desc: "LM Studio, llama-server, Ollama… (API compatibile OpenAI). Gratuito, nessuna chiave.", Icon: HardDrive },
  {
    value: "claude-code",
    title: "Claude (abbonamento)",
    desc: "Usa il tuo piano Pro/Max tramite la CLI di Claude Code già loggata. Nessuna API key.",
    Icon: Sparkles,
  },
  { value: "anthropic", title: "Anthropic API", desc: "API cloud a consumo: richiede una chiave qui o in .env.local.", Icon: Cloud },
  { value: "off", title: "Disattivato", desc: "Solo consultazione ed esamini precaricati, nessuna chiamata AI.", Icon: PowerOff },
];

export default function SettingsPage() {
  const settings = useStore((s) => s.settings);
  const saveSettings = useStore((s) => s.saveSettings);
  const importBackup = useStore((s) => s.importBackup);
  const refreshAIStatus = useStore((s) => s.refreshAIStatus);
  const replaceAll = useStore((s) => s.replaceAll);
  const subjects = useStore((s) => s.subjects);
  const prefs = useStore((s) => s.prefs);
  const languages = useStore((s) => s.languages);
  const updatePrefs = useStore((s) => s.updatePrefs);
  const [dailyLimit, setDailyLimit] = useState(() => (prefs.maxDailyMinutes ? String(prefs.maxDailyMinutes) : ""));

  const [form, setForm] = useState<AISettings>(settings);
  const [test, setTest] = useState<AIStatusState | null>(null);
  const [testing, setTesting] = useState(false);
  const [sample, setSample] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [warnings, setWarnings] = useState<string[]>([]);
  /** Nuova API key in corso di scrittura: quella salvata non arriva mai al browser */
  const [newKey, setNewKey] = useState("");
  const importRef = useRef<HTMLInputElement>(null);

  useEffect(() => setForm(settings), [settings]);

  const set = <K extends keyof AISettings>(k: K, v: AISettings[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setSaved(false);
  };

  /** Salva sul server, che può correggere i valori non ammessi: gli avvisi vengono mostrati. */
  async function persistForm(apiKey: string | null | undefined = newKey.trim() || undefined) {
    const r = await saveSettings(form, apiKey);
    setForm(r.settings);
    setWarnings(r.warnings);
    setNewKey("");
    setSaved(true);
  }

  // Il server usa solo le impostazioni salvate, quindi la prova le salva prima
  async function runTest() {
    setTesting(true);
    setError(null);
    setSample(null);
    setTest(null);
    try {
      await persistForm();
      const st = await refreshAIStatus();
      setTest(st);
      if (st.online) {
        const text = await callAI([{ role: "user", content: "Rispondi solo con: 'Motore AI pronto.'" }]);
        setSample(text.slice(0, 200));
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setTesting(false);
    }
  }

  async function save(apiKey?: string | null) {
    setSaving(true);
    setError(null);
    try {
      await persistForm(apiKey);
      void refreshAIStatus();
    } catch (err) {
      setError(`Salvataggio non riuscito: ${(err as Error).message}`);
    } finally {
      setSaving(false);
    }
  }

  function exportData() {
    const { hasAnthropicKey: _, ...exported } = settings;
    const db = { version: 1, subjects, settings: exported, prefs, languages };
    const blob = new Blob([JSON.stringify(db, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `studio-hub-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function importData(file: File | undefined) {
    if (!file) return;
    try {
      const db = JSON.parse(await file.text()) as { subjects?: unknown };
      if (!Array.isArray(db.subjects)) throw new Error("file non valido: manca l'elenco delle materie");
      if (!confirm(`Importare ${db.subjects.length} materie? I dati attuali verranno sostituiti.`)) return;
      setError(null);
      await importBackup(db);
      void refreshAIStatus();
    } catch (err) {
      setError(`Importazione fallita: ${(err as Error).message}`);
    } finally {
      if (importRef.current) importRef.current.value = "";
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-8">
      <h1 className="text-2xl font-semibold">Impostazioni</h1>

      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold">Aspetto</h2>
          <p className="text-sm text-zinc-400">Tema scuro, chiaro o uguale a quello del sistema operativo.</p>
        </div>
        <ThemeToggle withLabels />
      </Card>

      <Card className="space-y-4">
        <h2 className="font-semibold">Provider</h2>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {PROVIDERS.map(({ value, title, desc, Icon }) => (
            <button
              key={value}
              onClick={() => set("provider", value)}
              className={clsx(
                "rounded-xl border p-3 text-left transition-colors",
                form.provider === value ? "border-indigo-500 bg-indigo-950/30" : "border-zinc-800 hover:border-zinc-700",
              )}
            >
              <div className="flex items-center gap-2 text-sm font-medium">
                <Icon className="h-4 w-4" /> {title}
              </div>
              <p className="mt-1 text-xs text-zinc-400">{desc}</p>
            </button>
          ))}
        </div>

        {form.provider === "local" && (
          <div className="grid gap-4 md:grid-cols-2">
            <label className="space-y-1 text-sm">
              <span className="text-zinc-400">URL base (compatibile OpenAI)</span>
              <input className={input} value={form.localBaseUrl} onChange={(e) => set("localBaseUrl", e.target.value)} />
              <span className="text-xs text-zinc-500">
                LM Studio: :1234/v1 · llama-server: :8080/v1 · Ollama: :11434/v1. Per un altro PC di casa autorizza prima il suo
                indirizzo in .env.local (LOCAL_LLM_ALLOWED_HOSTS).
              </span>
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-zinc-400">Modello</span>
              {test?.models?.length ? (
                <select className={input} value={form.localModel} onChange={(e) => set("localModel", e.target.value)}>
                  <option value="">(primo modello disponibile)</option>
                  {test.models.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  className={input}
                  value={form.localModel}
                  placeholder="vuoto = primo modello caricato"
                  onChange={(e) => set("localModel", e.target.value)}
                />
              )}
              <span className="text-xs text-zinc-500">Premi &quot;Salva e testa connessione&quot; per caricare l&apos;elenco dei modelli.</span>
            </label>
          </div>
        )}

        {form.provider === "claude-code" && (
          <div className="space-y-3">
            <div className="grid gap-4 md:grid-cols-2">
              <label className="space-y-1 text-sm">
                <span className="text-zinc-400">Modello</span>
                <select
                  className={input}
                  value={["sonnet", "opus", "haiku"].includes(form.claudeCodeModel) ? form.claudeCodeModel : "custom"}
                  onChange={(e) => set("claudeCodeModel", e.target.value === "custom" ? "" : e.target.value)}
                >
                  <option value="sonnet">Sonnet (consigliato: veloce e preciso)</option>
                  <option value="opus">Opus (più capace, consuma più quota)</option>
                  <option value="haiku">Haiku (rapidissimo, consuma meno quota)</option>
                  <option value="custom">Altro (nome completo)…</option>
                </select>
                {!["sonnet", "opus", "haiku"].includes(form.claudeCodeModel) && (
                  <input
                    className={input}
                    value={form.claudeCodeModel}
                    placeholder="es. claude-sonnet-5-5"
                    onChange={(e) => set("claudeCodeModel", e.target.value)}
                  />
                )}
              </label>
              <label className="space-y-1 text-sm">
                <span className="text-zinc-400">Comando CLI</span>
                <input className={input} value={form.claudeCodePath} onChange={(e) => set("claudeCodePath", e.target.value)} />
                <span className="text-xs text-zinc-500">&quot;claude&quot; se è nel PATH, altrimenti il percorso completo dell&apos;eseguibile.</span>
              </label>
            </div>
            <p className="rounded-lg bg-zinc-950 px-3 py-2 text-xs text-zinc-400">
              Le richieste consumano la quota del tuo piano (la stessa di claude.ai e Claude Code). Claude viene eseguito senza strumenti,
              fuori dalla cartella del progetto: risponde soltanto, non legge né modifica file. Se non sei loggato, apri un terminale, esegui{" "}
              <code className="text-indigo-200">claude</code> e poi <code className="text-indigo-200">/login</code>. Temperatura e
              max token non si applicano a questo provider; puoi invece alzare &quot;Max caratteri di materiale&quot; (es. 60000), perché
              Claude gestisce contesti molto lunghi.
            </p>
          </div>
        )}

        {form.provider === "anthropic" && (
          <div className="grid gap-4 md:grid-cols-2">
            <label className="space-y-1 text-sm">
              <span className="text-zinc-400">API key</span>
              <input
                type="password"
                autoComplete="off"
                className={input}
                value={newKey}
                placeholder={settings.hasAnthropicKey ? "Chiave salvata: scrivi per sostituirla" : "vuoto = usa ANTHROPIC_API_KEY da .env.local"}
                onChange={(e) => {
                  setNewKey(e.target.value);
                  setSaved(false);
                }}
              />
              <span className="block text-xs text-zinc-500">
                Salvata in chiaro in data/db.json sul tuo PC: non viene mai rimandata al browser né inclusa negli export.
              </span>
              {settings.hasAnthropicKey && (
                <button
                  type="button"
                  disabled={saving || testing}
                  onClick={() => {
                    if (confirm("Cancellare la API key salvata?")) void save(null);
                  }}
                  className="text-xs text-red-400 hover:underline disabled:opacity-50"
                >
                  Cancella la chiave salvata
                </button>
              )}
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-zinc-400">Modello</span>
              <input className={input} value={form.anthropicModel} onChange={(e) => set("anthropicModel", e.target.value)} />
            </label>
          </div>
        )}

        {form.provider !== "off" && (
          <div className="grid gap-4 md:grid-cols-3">
            <label className="space-y-1 text-sm">
              <span className="text-zinc-400">Temperatura: {form.temperature.toFixed(2)}</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={form.temperature}
                onChange={(e) => set("temperature", Number(e.target.value))}
                className="w-full accent-indigo-500"
              />
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-zinc-400">Max token risposta</span>
              <input type="number" min={512} max={32000} step={256} className={input} value={form.maxTokens} onChange={(e) => set("maxTokens", Number(e.target.value))} />
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-zinc-400">Max caratteri di materiale</span>
              <input
                type="number"
                min={1000}
                max={400000}
                step={1000}
                className={input}
                value={form.maxContextChars}
                onChange={(e) => set("maxContextChars", Number(e.target.value))}
              />
              <span className="text-xs text-zinc-500">Riducilo con modelli locali a contesto corto.</span>
            </label>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <Button loading={saving} disabled={testing} onClick={() => void save()}>
            Salva impostazioni
          </Button>
          {form.provider !== "off" && (
            <Button variant="secondary" loading={testing} disabled={saving} title="Salva le impostazioni e prova il motore AI" onClick={runTest}>
              <PlugZap className="h-4 w-4" /> Salva e testa connessione
            </Button>
          )}
          {saved && <span className="text-sm text-emerald-400">Salvate.</span>}
        </div>

        {warnings.length > 0 && (
          <ul className="space-y-1 rounded-lg bg-amber-950/40 px-3 py-2 text-sm text-amber-200">
            {warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        )}

        {test && (
          <div
            className={clsx(
              "flex items-start gap-2 rounded-lg px-3 py-2 text-sm",
              test.online ? "bg-emerald-950/40 text-emerald-200" : "bg-red-950/40 text-red-200",
            )}
          >
            {test.online ? <CheckCircle2 className="mt-0.5 h-4 w-4" /> : <XCircle className="mt-0.5 h-4 w-4" />}
            <div>
              {test.message}
              {sample && <div className="mt-1 text-xs opacity-80">Risposta di prova: “{sample}”</div>}
            </div>
          </div>
        )}
        {error && <ErrorBox>{error}</ErrorBox>}
      </Card>

      <div id="studio" className="scroll-mt-6">
      <Card className="space-y-4">
        <div>
          <h2 className="flex items-center gap-2 font-semibold">
            <Timer className="h-4 w-4 text-rose-400" /> Timer e calendario
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            Lezioni teoriche: pomodoro a durata fissa. Lezioni pratiche: la pausa viene calcolata a fine lezione in base a quanto hai
            lavorato, alla difficoltà e alla stanchezza della giornata. Le modifiche si salvano subito.
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-4">
          {(
            [
              ["pomodoroWorkMin", "Pomodoro (min)", 10, 90],
              ["pomodoroShortBreakMin", "Pausa breve (min)", 2, 30],
              ["pomodoroLongBreakMin", "Pausa lunga (min)", 5, 60],
              ["pomodoroLongEvery", "Pausa lunga ogni N pomodori", 2, 8],
            ] as const
          ).map(([key, label, min, max]) => (
            <label key={key} className="space-y-1 text-sm">
              <span className="text-zinc-400">{label}</span>
              <input
                type="number"
                min={min}
                max={max}
                className={input}
                value={prefs[key]}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (Number.isFinite(v) && v >= min && v <= max) updatePrefs({ [key]: v });
                }}
              />
            </label>
          ))}
        </div>
        <div className="flex flex-wrap gap-6 text-sm">
          <label className="flex items-center gap-2">
            <input type="checkbox" className="accent-indigo-500" checked={prefs.sound} onChange={(e) => updatePrefs({ sound: e.target.checked })} />
            Avviso sonoro a fine fase
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              className="accent-indigo-500"
              checked={prefs.allowSkipBreak}
              onChange={(e) => updatePrefs({ allowSkipBreak: e.target.checked })}
            />
            Permetti di saltare le pause <span className="text-xs text-zinc-500">(sconsigliato)</span>
          </label>
        </div>
        <label className="block max-w-sm space-y-1 text-sm">
          <span className="text-zinc-400">Limite di studio al giorno nel piano unico (minuti)</span>
          <input
            type="number"
            min={30}
            max={900}
            step={15}
            className={input}
            placeholder="Nessun limite"
            value={dailyLimit}
            onChange={(e) => {
              setDailyLimit(e.target.value);
              const v = Number(e.target.value);
              if (!e.target.value) updatePrefs({ maxDailyMinutes: undefined });
              else if (Number.isFinite(v) && v >= 30 && v <= 900) updatePrefs({ maxDailyMinutes: v });
            }}
          />
          <span className="block text-xs text-zinc-500">Vuoto = nessun limite. Una lezione media vale circa 45 minuti.</span>
        </label>
        <div className="space-y-2 text-sm">
          <span className="text-zinc-400">Giorni di riposo nel calendario verso l&apos;esame</span>
          <div className="flex flex-wrap gap-2">
            {[1, 2, 3, 4, 5, 6, 0].map((d) => {
              const on = prefs.restWeekdays.includes(d);
              return (
                <button
                  key={d}
                  onClick={() =>
                    updatePrefs({ restWeekdays: on ? prefs.restWeekdays.filter((x) => x !== d) : [...prefs.restWeekdays, d].sort() })
                  }
                  className={clsx(
                    "rounded-lg border px-3 py-1.5",
                    on ? "border-indigo-500 bg-indigo-950/40 text-indigo-200" : "border-zinc-800 text-zinc-400 hover:border-zinc-700",
                  )}
                >
                  {WEEKDAY_NAMES[d]}
                </button>
              );
            })}
          </div>
        </div>
      </Card>
      </div>

      <Card className="space-y-3 text-sm text-zinc-400">
        <h2 className="font-semibold text-zinc-100">Come avviare un LLM locale gratuito</h2>
        <ol className="list-decimal space-y-1 pl-5">
          <li>
            <strong>LM Studio</strong>: scarica un modello (es. Qwen2.5-Coder 7B/14B Instruct, Llama 3.1 8B Instruct), vai su
            &quot;Developer&quot; e avvia il server (porta 1234).
          </li>
          <li>
            <strong>llama.cpp</strong>: <code className="text-indigo-200">llama-server -m modello.gguf --port 8080 -c 16384</code> e usa
            <code className="text-indigo-200"> http://localhost:8080/v1</code>.
          </li>
          <li>
            <strong>Ollama</strong>: <code className="text-indigo-200">ollama run qwen2.5-coder:7b</code> e usa{" "}
            <code className="text-indigo-200">http://localhost:11434/v1</code>.
          </li>
        </ol>
        <p>Modelli da 7B+ con contesto ≥ 8k token danno risultati affidabili per piani, lezioni e correzioni.</p>
      </Card>

      <Card className="space-y-3">
        <h2 className="font-semibold">Dati</h2>
        <p className="text-sm text-zinc-400">
          Tutto è salvato in <code>data/db.json</code> nella cartella del progetto (con backup automatico in <code>data/db.backup.json</code>).
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={exportData}>
            <Download className="h-4 w-4" /> Esporta backup
          </Button>
          <input ref={importRef} type="file" accept=".json" className="hidden" onChange={(e) => void importData(e.target.files?.[0])} />
          <Button variant="secondary" onClick={() => importRef.current?.click()}>
            <Upload className="h-4 w-4" /> Importa backup
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              if (confirm("Aggiungere di nuovo le materie dimostrative?")) {
                const existing = new Set(subjects.map((s) => s.id));
                replaceAll({ subjects: [...subjects, ...seedSubjects().filter((s) => !existing.has(s.id))], settings });
              }
            }}
          >
            Ripristina materie demo
          </Button>
        </div>
      </Card>
    </div>
  );
}
