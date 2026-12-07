"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Code2, Layers, Plus, Sparkles, Zap } from "lucide-react";
import { useStore } from "@/lib/store";
import { setupLanguageTrack } from "@/lib/ai/client";
import {
  defaultTopics,
  detectLanguages,
  languageLabel,
  masteryBand,
  newTrack,
  normalizeLanguage,
  trackMastery,
  type DetectedLanguage,
} from "@/lib/languages";
import { dueCards } from "@/lib/srs";
import { OfflineNotice } from "@/components/AIStatusIndicator";
import { Button, Card, ErrorBox, ProgressBar } from "@/components/ui";

export default function LanguagesPage() {
  const router = useRouter();
  const subjects = useStore((s) => s.subjects);
  const languages = useStore((s) => s.languages);
  const settings = useStore((s) => s.settings);
  const aiOnline = useStore((s) => s.ai.online);
  const addLanguage = useStore((s) => s.addLanguage);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<{ language: string; message: string } | null>(null);
  const [custom, setCustom] = useState("");

  const detected = detectLanguages(subjects);
  const tracked = new Set(languages.map((t) => t.language));
  const toStart = detected.filter((d) => !tracked.has(d.language));

  async function start(language: string, info?: DetectedLanguage, useAI = aiOnline) {
    const existing = languages.find((t) => t.language === language);
    if (existing) return router.push(`/languages/${existing.id}`);
    setBusy(language);
    setError(null);
    try {
      let track = newTrack(language);
      if (useAI) {
        const label = languageLabel(language);
        const lessons = (info?.lessons ?? []).map((l) => `${l.title} (${l.subject})`);
        const { topics, diagnostic } = await setupLanguageTrack(
          settings,
          label,
          lessons,
          defaultTopics(language).map((t) => t.title),
        );
        track = { ...newTrack(language, topics), diagnostic };
      }
      addLanguage(track);
      router.push(`/languages/${track.id}`);
    } catch (err) {
      setError({ language, message: (err as Error).message });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-8">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-semibold">
          <Zap className="h-6 w-6 text-amber-400" /> Ripasso linguaggi
        </h1>
        <p className="mt-1 text-sm text-zinc-400">
          Torna padrone di un linguaggio che hai già studiato: un test veloce trova cosa hai dimenticato, poi ripassi solo
          quello con schede lampo, esercizi a tempo e flashcard. I linguaggi compaiono qui da soli man mano che li usi nelle
          lezioni pratiche.
        </p>
      </div>

      <OfflineNotice action="la creazione del test di partenza e degli esercizi" />
      {busy && (
        <p className="text-sm text-amber-200">
          Preparo argomenti e test di partenza di {languageLabel(busy)} sulle tue lezioni: può richiedere circa un minuto…
        </p>
      )}
      {error && (
        <ErrorBox>
          {error.message}{" "}
          <button className="underline" onClick={() => start(error.language, undefined, false)}>
            Crea il percorso senza AI
          </button>
        </ErrorBox>
      )}

      {languages.length > 0 && (
        <div className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-500">I tuoi percorsi</h2>
          <div className="grid gap-3 md:grid-cols-2">
            {languages.map((t) => {
              const m = trackMastery(t);
              const mastered = t.topics.filter((x) => masteryBand(x) === "mastered").length;
              const due = dueCards(t.flashcards).length;
              return (
                <Link key={t.id} href={`/languages/${t.id}`} className="block rounded-xl border border-zinc-800 bg-zinc-900/50 p-4 hover:border-zinc-600">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 font-medium">
                      <Code2 className="h-4 w-4 text-emerald-400" /> {languageLabel(t.language)}
                    </span>
                    <span className="text-sm tabular-nums text-zinc-300">{m}%</span>
                  </div>
                  <ProgressBar percent={m} size="sm" className="mt-2" />
                  <div className="mt-2 flex justify-between text-xs text-zinc-500">
                    <span>
                      {mastered}/{t.topics.length} argomenti padroneggiati · {t.attempts.length} esercizi
                    </span>
                    {due > 0 && (
                      <span className="flex items-center gap-1 text-indigo-300">
                        <Layers className="h-3 w-3" /> {due}
                      </span>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      )}

      <div className="space-y-2">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-500">Linguaggi delle tue materie</h2>
        <Card className="p-0">
          {toStart.length === 0 ? (
            <p className="p-5 text-sm text-zinc-500">
              {detected.length
                ? "Hai già un percorso per tutti i linguaggi usati nelle tue lezioni."
                : "Nessuna lezione pratica ancora: i linguaggi delle esercitazioni compariranno qui."}
            </p>
          ) : (
            <ul className="divide-y divide-zinc-800">
              {toStart.map((d) => (
                <li key={d.language} className="flex items-center gap-3 px-4 py-3 text-sm">
                  <Code2 className="h-4 w-4 text-emerald-400" />
                  <div className="flex-1">
                    <div className="font-medium">{languageLabel(d.language)}</div>
                    <div className="text-xs text-zinc-500">
                      {d.lessonsTotal} lezioni pratiche ({d.lessonsDone} completate) in{" "}
                      {[...new Set(d.lessons.map((l) => l.subject))].join(", ")}
                    </div>
                  </div>
                  <Button size="sm" loading={busy === d.language} disabled={!!busy} onClick={() => start(d.language, d)}>
                    {aiOnline && <Sparkles className="h-3.5 w-3.5" />} Inizia il ripasso
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card className="space-y-2">
        <h2 className="font-semibold">Un altro linguaggio</h2>
        <p className="text-sm text-zinc-400">Per un linguaggio studiato fuori dall&apos;app (es. C, Java, Python, SQL).</p>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const key = normalizeLanguage(custom);
            if (key) void start(key, detected.find((d) => d.language === key));
          }}
        >
          <input
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            placeholder="Nome del linguaggio"
            className="flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm outline-none focus:border-indigo-500"
          />
          <Button type="submit" disabled={!custom.trim() || !!busy} loading={!!busy && busy === normalizeLanguage(custom)}>
            <Plus className="h-4 w-4" /> Aggiungi
          </Button>
        </form>
      </Card>
    </div>
  );
}
