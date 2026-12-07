"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import clsx from "clsx";
import { BookOpen, ChevronDown, ChevronRight, ClipboardCheck, Code2, Dumbbell, Gauge, Layers, RefreshCw, Sparkles, Trash2, Zap } from "lucide-react";
import { useStore } from "@/lib/store";
import { generateCheatSheet, generateLanguageFlashcards, setupLanguageTrack } from "@/lib/ai/client";
import {
  BAND_LABEL,
  detectLanguages,
  languageLabel,
  masteryBand,
  minutesToday,
  SELF_ASSESS,
  speedRatio,
  trackMastery,
  weakestTopics,
  type MasteryBand,
} from "@/lib/languages";
import { dueCards } from "@/lib/srs";
import { nowIso } from "@/lib/utils";
import LanguageDiagnostic from "@/components/LanguageDiagnostic";
import Markdown from "@/components/Markdown";
import { OfflineNotice } from "@/components/AIStatusIndicator";
import { Badge, Button, Card, ErrorBox, ProgressBar } from "@/components/ui";

const BAND_TONE: Record<MasteryBand, "zinc" | "red" | "amber" | "green"> = {
  new: "zinc",
  weak: "red",
  recovering: "amber",
  mastered: "green",
};

export default function LanguageTrackPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const track = useStore((s) => s.languages.find((t) => t.id === id));
  const settings = useStore((s) => s.settings);
  const subjects = useStore((s) => s.subjects);
  const aiOnline = useStore((s) => s.ai.online);
  const updateLanguage = useStore((s) => s.updateLanguage);
  const deleteLanguage = useStore((s) => s.deleteLanguage);
  const addFlashcards = useStore((s) => s.addFlashcards);
  const [view, setView] = useState<"main" | "test" | "self">("main");
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (!track) return <div className="p-10 text-zinc-400">Percorso non trovato.</div>;

  const label = languageLabel(track.language);
  const mastery = trackMastery(track);
  const anyAssessed = track.topics.some((t) => t.assessed);
  const mastered = track.topics.filter((t) => masteryBand(t) === "mastered").length;
  const due = dueCards(track.flashcards).length;
  const speed = speedRatio(track.attempts);
  const correctRate = track.attempts.length
    ? Math.round((track.attempts.filter((a) => a.score >= 0.8).length / track.attempts.length) * 100)
    : null;
  const ordered = weakestTopics(track, track.topics.length);
  const canTest = !!track.diagnostic && !track.diagnostic.done;

  async function run(key: string, fn: () => Promise<void>) {
    setBusy(key);
    setError(null);
    setNotice(null);
    try {
      await fn();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const makeTest = () =>
    run("test", async () => {
      // percorso creato senza AI: si generano argomenti mirati + test
      const lessons = (detectLanguages(subjects).find((d) => d.language === track.language)?.lessons ?? []).map(
        (l) => `${l.title} (${l.subject})`,
      );
      const { topics, diagnostic } = await setupLanguageTrack(settings, label, lessons, track.topics.map((t) => t.title));
      const keepTopics = track.attempts.length > 0;
      if (keepTopics) {
        // ci sono già esercizi legati agli argomenti: si tengono e si usa solo il test, ricollegando per titolo
        const byTitle = new Map(track.topics.map((t) => [t.title.toLowerCase(), t.id]));
        const topicOf: Record<string, string> = {};
        Object.entries(diagnostic.topicOf).forEach(([qid, tid], i) => {
          const title = topics.find((t) => t.id === tid)?.title.toLowerCase() ?? "";
          topicOf[qid] = byTitle.get(title) ?? track.topics[Math.floor(i / 2) % track.topics.length].id;
        });
        updateLanguage(track.id, (t) => ({ ...t, diagnostic: { questions: diagnostic.questions, topicOf } }));
      } else {
        updateLanguage(track.id, (t) => ({ ...t, topics, diagnostic }));
      }
      setView("test");
    });

  const makeSheet = (topicId: string) =>
    run(`sheet:${topicId}`, async () => {
      const topic = track.topics.find((t) => t.id === topicId)!;
      const md = await generateCheatSheet(settings, label, topic);
      updateLanguage(track.id, (t) => ({
        ...t,
        topics: t.topics.map((x) => (x.id === topicId ? { ...x, sheet: md, sheetAt: nowIso() } : x)),
      }));
    });

  const makeCards = (topicId: string) =>
    run(`cards:${topicId}`, async () => {
      const topic = track.topics.find((t) => t.id === topicId)!;
      const cards = await generateLanguageFlashcards(settings, label, topic);
      const existing = new Set((track.flashcards ?? []).map((c) => c.front.trim()));
      const fresh = cards.filter((c) => !existing.has(c.front.trim()));
      addFlashcards(track.id, fresh);
      setNotice(`${fresh.length} flashcard aggiunte su "${topic.title}": le trovi nel Ripasso di oggi.`);
    });

  if (view === "test" && track.diagnostic) {
    return (
      <div className="mx-auto max-w-3xl space-y-6 p-8">
        <div>
          <button onClick={() => setView("main")} className="text-xs text-zinc-500 hover:text-zinc-300">
            ← Ripasso {label}
          </button>
          <h1 className="mt-1 flex items-center gap-2 text-2xl font-semibold">
            <ClipboardCheck className="h-6 w-6 text-amber-400" /> Test di partenza · {label}
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            {track.diagnostic.questions.length} domande veloci, circa {Math.max(5, Math.round(track.diagnostic.questions.length * 0.75))}{" "}
            minuti. Rispondi a memoria, senza cercare: serve a capire cosa ripassare.
          </p>
        </div>
        <LanguageDiagnostic track={track} onDone={() => setView("main")} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/languages" className="text-xs text-zinc-500 hover:text-zinc-300">
            Ripasso linguaggi
          </Link>
          <h1 className="mt-1 flex items-center gap-2 text-2xl font-semibold">
            <Code2 className="h-6 w-6 text-emerald-400" /> {label}
          </h1>
        </div>
        <Button
          variant="ghost"
          onClick={() => {
            if (confirm(`Eliminare il percorso di ripasso di ${label} con esercizi e flashcard?`)) {
              deleteLanguage(track.id);
              router.push("/languages");
            }
          }}
        >
          <Trash2 className="h-4 w-4" /> Elimina
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { k: "Padronanza", v: `${mastery}%` },
          { k: "Argomenti padroneggiati", v: `${mastered}/${track.topics.length}` },
          { k: "Esercizi giusti", v: correctRate === null ? "—" : `${correctRate}% di ${track.attempts.length}` },
          {
            k: "Velocità",
            v: speed === null ? "—" : speed <= 1 ? "nei tempi" : `${speed.toFixed(1)}× il tempo`,
          },
        ].map(({ k, v }) => (
          <Card key={k} className="p-4">
            <div className="text-lg font-semibold tabular-nums">{v}</div>
            <div className="text-xs text-zinc-500">{k}</div>
          </Card>
        ))}
      </div>
      <ProgressBar percent={mastery} />

      <OfflineNotice action="test, schede lampo e nuovi esercizi" />
      {error && <ErrorBox>{error}</ErrorBox>}
      {notice && <p className="text-sm text-emerald-300">{notice}</p>}

      {!anyAssessed && (
        <Card className="space-y-3 border-amber-900/60">
          <h2 className="font-semibold">1 · Scopri cosa ricordi</h2>
          <p className="text-sm text-zinc-400">
            Prima di ripassare, misura il punto di partenza: così non perdi tempo su quello che sai già.
          </p>
          <div className="flex flex-wrap gap-2">
            {canTest ? (
              <Button onClick={() => setView("test")}>
                <ClipboardCheck className="h-4 w-4" /> Fai il test di partenza ({track.diagnostic!.questions.length} domande)
              </Button>
            ) : (
              <Button disabled={!aiOnline} loading={busy === "test"} onClick={makeTest}>
                <Sparkles className="h-4 w-4" /> Genera il test di partenza
              </Button>
            )}
            <Button variant="secondary" onClick={() => setView(view === "self" ? "main" : "self")}>
              Autovalutazione veloce (1 minuto)
            </Button>
          </div>
        </Card>
      )}

      <div className="grid gap-3 md:grid-cols-2">
        <Link
          href={`/languages/${track.id}/practice/mix`}
          className="flex items-center gap-3 rounded-xl border border-indigo-800 bg-indigo-950/40 p-4 hover:border-indigo-600"
        >
          <Zap className="h-6 w-6 text-amber-300" />
          <div>
            <div className="font-medium">Sessione rapida</div>
            <div className="text-xs text-zinc-400">Esercizi a tempo sui 3 argomenti più deboli · circa 15 minuti</div>
          </div>
        </Link>
        <Link href="/review" className="flex items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-900/50 p-4 hover:border-zinc-600">
          <Layers className="h-6 w-6 text-indigo-300" />
          <div>
            <div className="font-medium">Flashcard di {label}</div>
            <div className="text-xs text-zinc-400">
              {due > 0 ? `${due} da ripassare oggi` : `${track.flashcards?.length ?? 0} schede · nessuna in scadenza oggi`}
            </div>
          </div>
        </Link>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-500">
            Argomenti {anyAssessed && "· dal più debole"}
          </h2>
          {anyAssessed && view !== "self" && (
            <button className="text-xs text-zinc-500 hover:text-zinc-300" onClick={() => setView("self")}>
              Correggi a mano la padronanza
            </button>
          )}
          {minutesToday(track) > 0 && <span className="text-xs text-zinc-500">oggi {minutesToday(track)} min di pratica</span>}
        </div>

        {view === "self" && (
          <p className="text-sm text-zinc-400">
            Per ogni argomento: quanto te lo ricordi? Basta un clic; esercizi e test poi correggeranno la stima.{" "}
            <button className="text-indigo-300 underline" onClick={() => setView("main")}>
              Fatto
            </button>
          </p>
        )}

        <Card className="p-0">
          <ul className="divide-y divide-zinc-800">
            {ordered.map((t) => {
              const band = masteryBand(t);
              const isOpen = open === t.id;
              return (
                <li key={t.id} className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <button onClick={() => setOpen(isOpen ? null : t.id)} className="flex min-w-0 flex-1 items-center gap-2 text-left text-sm">
                      {isOpen ? <ChevronDown className="h-4 w-4 shrink-0 text-zinc-500" /> : <ChevronRight className="h-4 w-4 shrink-0 text-zinc-500" />}
                      <span className="truncate">{t.title}</span>
                    </button>
                    {view === "self" ? (
                      <div className="flex gap-1">
                        {SELF_ASSESS.map((o) => (
                          <button
                            key={o.label}
                            onClick={() =>
                              updateLanguage(track.id, (x) => ({
                                ...x,
                                topics: x.topics.map((y) => (y.id === t.id ? { ...y, mastery: o.mastery, assessed: true } : y)),
                              }))
                            }
                            className={clsx(
                              "rounded-md border px-2 py-1 text-xs",
                              t.assessed && t.mastery === o.mastery
                                ? "border-indigo-500 bg-indigo-950/40 text-indigo-200"
                                : "border-zinc-800 text-zinc-400 hover:border-zinc-600",
                            )}
                          >
                            {o.label}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <>
                        <Badge tone={BAND_TONE[band]}>{BAND_LABEL[band]}</Badge>
                        <div className="flex w-32 items-center gap-2">
                          <ProgressBar percent={t.assessed ? t.mastery : 0} size="sm" />
                          <span className="w-8 text-right text-xs tabular-nums text-zinc-500">{t.assessed ? `${t.mastery}%` : "—"}</span>
                        </div>
                        <Link href={`/languages/${track.id}/practice/${t.id}`}>
                          <Button size="sm" variant="secondary">
                            <Dumbbell className="h-3.5 w-3.5" /> Allenati
                          </Button>
                        </Link>
                      </>
                    )}
                  </div>

                  {isOpen && (
                    <div className="mt-3 space-y-3 pl-6">
                      {t.sheet ? (
                        <>
                          <div className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-4">
                            <Markdown>{t.sheet}</Markdown>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <Button size="sm" disabled={!aiOnline || !!busy} loading={busy === `cards:${t.id}`} onClick={() => makeCards(t.id)}>
                              <Layers className="h-3.5 w-3.5" /> Crea flashcard da questa scheda
                            </Button>
                            <Button size="sm" variant="ghost" disabled={!aiOnline || !!busy} loading={busy === `sheet:${t.id}`} onClick={() => makeSheet(t.id)}>
                              <RefreshCw className="h-3.5 w-3.5" /> Rigenera
                            </Button>
                          </div>
                        </>
                      ) : (
                        <div className="flex items-center gap-3 text-sm text-zinc-400">
                          <BookOpen className="h-4 w-4" />
                          <span className="flex-1">Scheda lampo: sintassi essenziale, idiomi e trappole, da leggere in 5 minuti.</span>
                          <Button size="sm" disabled={!aiOnline || !!busy} loading={busy === `sheet:${t.id}`} onClick={() => makeSheet(t.id)}>
                            <Sparkles className="h-3.5 w-3.5" /> Genera la scheda
                          </Button>
                        </div>
                      )}
                      {track.attempts.some((a) => a.topicId === t.id) && (
                        <p className="flex items-center gap-2 text-xs text-zinc-500">
                          <Gauge className="h-3.5 w-3.5" />
                          {track.attempts.filter((a) => a.topicId === t.id).length} esercizi su questo argomento
                        </p>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
        <p className="text-xs text-zinc-500">
          Metodo consigliato: leggi la scheda lampo dell&apos;argomento più debole → allenati con gli esercizi a tempo → gli errori
          finiscono nelle flashcard e tornano nei giorni giusti. Un argomento è &quot;padroneggiato&quot; quando lo risolvi giusto e
          nei tempi anche al livello avanzato.
        </p>
      </div>
    </div>
  );
}
