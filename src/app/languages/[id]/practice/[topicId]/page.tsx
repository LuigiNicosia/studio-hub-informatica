"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { Bug, CheckCircle2, Clock, Eye, PenLine, Play, RotateCcw, SkipForward, Sparkles, Terminal, XCircle, Zap } from "lucide-react";
import { useStore } from "@/lib/store";
import { generateDrills, reviewDrill } from "@/lib/ai/client";
import {
  applyAttempt,
  cardFromDrill,
  drillLevel,
  languageLabel,
  offlineDrills,
  UNASSESSED_MASTERY,
  weakestTopics,
} from "@/lib/languages";
import { notify, playChime, practicalBreak, useTimer } from "@/lib/pomodoro";
import { todayStr } from "@/lib/dates";
import { nowIso } from "@/lib/utils";
import type { CodeReview, Drill, DrillKind } from "@/lib/types";
import CodeEditor from "@/components/CodeEditor";
import { OfflineNotice } from "@/components/AIStatusIndicator";
import { Badge, Button, Card, ErrorBox } from "@/components/ui";

const KIND: Record<DrillKind, { label: string; Icon: typeof Bug; hint: string }> = {
  write: { label: "Scrivi", Icon: PenLine, hint: "Scrivi il codice richiesto" },
  predict: { label: "Cosa stampa?", Icon: Terminal, hint: "Esegui il codice a mente e scrivi l'output esatto" },
  fix: { label: "Trova il bug", Icon: Bug, hint: "Correggi il codice perché faccia quello richiesto" },
};
const LEVEL = { 1: "base", 2: "intermedio", 3: "avanzato" } as const;

interface Outcome {
  score: number;
  timeSec: number;
  review?: CodeReview;
}
interface Row {
  drill: Drill;
  score: number;
  timeSec: number;
  before: number;
  after: number;
}

const fmt = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
const normalize = (s: string) => s.replace(/\r/g, "").split("\n").map((l) => l.trimEnd()).join("\n").trim();

export default function PracticePage() {
  const { id, topicId } = useParams<{ id: string; topicId: string }>();
  const track = useStore((s) => s.languages.find((t) => t.id === id));
  const settings = useStore((s) => s.settings);
  const prefs = useStore((s) => s.prefs);
  const aiOnline = useStore((s) => s.ai.online);
  const updateLanguage = useStore((s) => s.updateLanguage);
  const addFlashcards = useStore((s) => s.addFlashcards);

  const [phase, setPhase] = useState<"setup" | "run" | "summary">("setup");
  const [count, setCount] = useState(5);
  const [queue, setQueue] = useState<Drill[]>([]);
  const [idx, setIdx] = useState(0);
  const [shownAt, setShownAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [answer, setAnswer] = useState("");
  const [code, setCode] = useState("");
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [selfGrade, setSelfGrade] = useState<{ timeSec: number } | null>(null);
  const [showSolution, setShowSolution] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [breakInfo, setBreakInfo] = useState<string | null>(null);
  const ended = useRef(false);

  const drill = queue[idx];
  const running = phase === "run" && !!drill && !outcome && !selfGrade;

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [running]);

  // Ctrl+Invio: verifica / avanti (le funzioni sono dichiarazioni, quindi già disponibili)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!track || phase !== "run" || !(e.ctrlKey || e.metaKey) || e.key !== "Enter") return;
      e.preventDefault();
      if (outcome) next();
      else void verify();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!track) return <div className="p-10 text-zinc-400">Percorso non trovato.</div>;

  const label = languageLabel(track.language);
  const timerTitle = `Ripasso ${label}`;
  const topics = topicId === "mix" ? weakestTopics(track, 3) : track.topics.filter((t) => t.id === topicId);
  const topicIds = topics.map((t) => t.id);
  const available = offlineDrills(track, topicIds, 100).length;
  const topicTitle = (tid: string) => track.topics.find((t) => t.id === tid)?.title ?? "";

  function show(list: Drill[], i: number) {
    const d = list[i];
    setIdx(i);
    setAnswer("");
    setCode(d?.code ?? "");
    setOutcome(null);
    setSelfGrade(null);
    setShowSolution(false);
    setError(null);
    setShownAt(Date.now());
    setNow(Date.now());
  }

  function begin(list: Drill[]) {
    if (!list.length) return;
    setQueue(list);
    setRows([]);
    ended.current = false;
    setBreakInfo(null);
    setPhase("run");
    show(list, 0);
    // è pratica: parte il cronometro di concentrazione (pausa calcolata alla fine)
    const t = useTimer.getState();
    if (t.phase === "idle") t.startFlow({ lessonTitle: timerTitle });
  }

  async function startWithAI() {
    if (!track) return;
    setBusy(true);
    setError(null);
    try {
      const drills = await generateDrills(
        settings,
        track,
        label,
        topics.map((t) => ({ topic: t, level: drillLevel(t.assessed ? t.mastery : 0) })),
        count,
      );
      updateLanguage(track.id, (t) => ({ ...t, drills: [...t.drills, ...drills] }));
      begin(drills);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const elapsed = () => Math.max(1, Math.round((Date.now() - shownAt) / 1000));

  /** Registra il risultato: storico, padronanza dell'argomento, flashcard se sbagliato. */
  function record(score: number, timeSec: number, review?: CodeReview) {
    if (!track || !drill) return;
    let before = 0;
    let after = 0;
    updateLanguage(track.id, (t) => ({
      ...t,
      attempts: [...t.attempts, { drillId: drill.id, topicId: drill.topicId, date: nowIso(), score, timeSec, targetSec: drill.targetSec }],
      topics: t.topics.map((x) => {
        if (x.id !== drill.topicId) return x;
        before = x.assessed ? x.mastery : UNASSESSED_MASTERY;
        after = applyAttempt(before, { score, timeSec, targetSec: drill.targetSec, level: drill.level });
        return { ...x, mastery: after, assessed: true };
      }),
    }));
    if (score < 0.6 && !(track.flashcards ?? []).some((c) => c.sourceRef === drill.id)) {
      addFlashcards(track.id, [cardFromDrill(track, drill)]);
    }
    setRows((r) => [...r, { drill, score, timeSec, before, after }]);
    setOutcome({ score, timeSec, review });
  }

  async function verify() {
    if (!drill || outcome || selfGrade) return;
    const timeSec = elapsed();
    if (drill.kind === "predict") {
      record(normalize(answer) === normalize(drill.expected) ? 1 : 0, timeSec);
      return;
    }
    if (!aiOnline) {
      setSelfGrade({ timeSec });
      setShowSolution(true);
      return;
    }
    setBusy(true);
    try {
      const review = await reviewDrill(settings, drill, track!.language, code);
      record(review.verdict === "correct" ? 1 : review.verdict === "partial" ? 0.5 : 0, timeSec, review);
    } catch (err) {
      setError(`Correzione AI non riuscita (${(err as Error).message}): confronta tu con la soluzione.`);
      setSelfGrade({ timeSec });
      setShowSolution(true);
    } finally {
      setBusy(false);
    }
  }

  function skip() {
    if (!drill || outcome) return;
    record(0, elapsed());
    setShowSolution(true);
  }

  function next() {
    if (idx + 1 < queue.length) show(queue, idx + 1);
    else finish();
  }

  /** Fine sessione: se hai lavorato abbastanza, pausa obbligatoria su misura. */
  function finish() {
    setPhase("summary");
    if (ended.current || !track) return;
    ended.current = true;
    const t = useTimer.getState();
    if (t.mode !== "flow" || t.phase !== "work" || t.lessonTitle !== timerTitle) return;
    const elapsedMin = t.startedAt ? (Date.now() - t.startedAt - t.pausedTotal) / 60_000 : 0;
    if (elapsedMin < 10) {
      setBreakInfo("Sessione breve: il cronometro continua, la pausa arriverà alla fine della prossima.");
      return;
    }
    const before = t.focusDay === todayStr() ? t.focusToday : 0;
    const minutes = t.finishWork();
    const day = todayStr();
    updateLanguage(track.id, (x) => ({ ...x, studyMinutes: { ...(x.studyMinutes ?? {}), [day]: (x.studyMinutes?.[day] ?? 0) + minutes } }));
    const wrong = rows.filter((r) => r.score < 0.6).length;
    const b = practicalBreak({ focusMin: minutes, focusTodayBefore: before, drills: { wrong, total: queue.length } });
    t.startBreak(b.minutes, "practical", b.reasons);
    if (prefs.sound) playChime();
    notify("Sessione completata: pausa!", `Pausa di ${b.minutes} minuti.`);
  }

  // ---------- setup ----------
  if (phase === "setup") {
    return (
      <div className="mx-auto max-w-3xl space-y-6 p-8">
        <div>
          <Link href={`/languages/${track.id}`} className="text-xs text-zinc-500 hover:text-zinc-300">
            Ripasso {label}
          </Link>
          <h1 className="mt-1 flex items-center gap-2 text-2xl font-semibold">
            <Zap className="h-6 w-6 text-amber-400" /> {topicId === "mix" ? "Sessione rapida" : "Allenamento"} · {label}
          </h1>
        </div>
        <Card className="space-y-4">
          <div className="space-y-1 text-sm">
            <div className="text-zinc-400">{topicId === "mix" ? "Gli argomenti più deboli:" : "Argomento:"}</div>
            <ul className="space-y-1">
              {topics.map((t) => (
                <li key={t.id} className="flex items-center gap-2">
                  <span className="flex-1">{t.title}</span>
                  <Badge>livello {LEVEL[drillLevel(t.assessed ? t.mastery : 0)]}</Badge>
                </li>
              ))}
            </ul>
          </div>
          <p className="text-sm text-zinc-400">
            Esercizi brevi a tempo di tre tipi: <strong>scrivi</strong> il codice, <strong>cosa stampa?</strong> e{" "}
            <strong>trova il bug</strong>. Rispondi giusto e nei tempi per far salire la padronanza; gli errori diventano
            flashcard. Il livello cresce da solo con la padronanza.
          </p>
          <label className="flex items-center gap-2 text-sm">
            <span className="text-zinc-400">Esercizi:</span>
            {[3, 5, 8].map((n) => (
              <button
                key={n}
                onClick={() => setCount(n)}
                className={clsx("rounded-md border px-3 py-1", count === n ? "border-indigo-500 bg-indigo-950/40" : "border-zinc-800 text-zinc-400")}
              >
                {n}
              </button>
            ))}
            <span className="text-xs text-zinc-500">≈ {count * 3} minuti</span>
          </label>
          <OfflineNotice action="la creazione di nuovi esercizi e la correzione del codice" />
          {error && <ErrorBox>{error}</ErrorBox>}
          <div className="flex flex-wrap gap-2">
            <Button disabled={!aiOnline || busy || !topics.length} loading={busy} onClick={startWithAI}>
              <Sparkles className="h-4 w-4" /> Nuovi esercizi
            </Button>
            <Button variant="secondary" disabled={!available || busy} onClick={() => begin(offlineDrills(track, topicIds, count))}>
              <RotateCcw className="h-4 w-4" /> Ripeti esercizi già fatti ({available})
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  // ---------- riepilogo ----------
  if (phase === "summary") {
    const ok = rows.filter((r) => r.score >= 0.8).length;
    const inTime = rows.filter((r) => r.score >= 0.8 && r.timeSec <= r.drill.targetSec).length;
    const byTopic = new Map<string, { before: number; after: number }>();
    for (const r of rows) {
      const cur = byTopic.get(r.drill.topicId);
      byTopic.set(r.drill.topicId, { before: cur?.before ?? r.before, after: r.after });
    }
    return (
      <div className="mx-auto max-w-3xl space-y-6 p-8">
        <h1 className="text-2xl font-semibold">Sessione completata</h1>
        <div className="grid grid-cols-3 gap-3">
          <Card className="p-4">
            <div className="text-2xl font-semibold tabular-nums">
              {ok}/{rows.length}
            </div>
            <div className="text-xs text-zinc-500">giusti</div>
          </Card>
          <Card className="p-4">
            <div className="text-2xl font-semibold tabular-nums">{inTime}</div>
            <div className="text-xs text-zinc-500">giusti e nei tempi</div>
          </Card>
          <Card className="p-4">
            <div className="text-2xl font-semibold tabular-nums">{rows.filter((r) => r.score < 0.6).length}</div>
            <div className="text-xs text-zinc-500">nuove flashcard dagli errori</div>
          </Card>
        </div>
        <Card className="space-y-2">
          <h2 className="font-semibold">Padronanza</h2>
          {[...byTopic.entries()].map(([tid, v]) => (
            <div key={tid} className="flex items-center justify-between text-sm">
              <span>{topicTitle(tid)}</span>
              <span className={clsx("tabular-nums", v.after >= v.before ? "text-emerald-400" : "text-red-400")}>
                {v.before}% → {v.after}%
              </span>
            </div>
          ))}
        </Card>
        {breakInfo && <p className="text-sm text-zinc-400">{breakInfo}</p>}
        <div className="flex gap-2">
          <Button onClick={() => setPhase("setup")}>
            <Play className="h-4 w-4" /> Un&apos;altra sessione
          </Button>
          <Link href={`/languages/${track.id}`}>
            <Button variant="secondary">Torna al percorso</Button>
          </Link>
        </div>
      </div>
    );
  }

  // ---------- esercizio ----------
  if (!drill) return null;
  const k = KIND[drill.kind];
  const liveSec = outcome?.timeSec ?? selfGrade?.timeSec ?? Math.max(0, Math.round((now - shownAt) / 1000));
  const over = liveSec > drill.targetSec;

  return (
    <div className="mx-auto max-w-5xl space-y-4 p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-zinc-500">
            {idx + 1}/{queue.length}
          </span>
          <Badge tone="indigo">
            <k.Icon className="h-3.5 w-3.5" /> {k.label}
          </Badge>
          <Badge>{topicTitle(drill.topicId)}</Badge>
          <Badge>{LEVEL[drill.level]}</Badge>
        </div>
        <div className={clsx("flex items-center gap-1.5 font-mono text-lg tabular-nums", over ? "text-amber-400" : "text-zinc-200")}>
          <Clock className="h-4 w-4" /> {fmt(liveSec)} <span className="text-sm text-zinc-500">/ {fmt(drill.targetSec)}</span>
        </div>
      </div>

      <Card className="space-y-2">
        <div className="text-xs uppercase tracking-wider text-zinc-500">{k.hint}</div>
        <div className="whitespace-pre-wrap text-zinc-100">{drill.prompt}</div>
      </Card>

      {drill.kind === "predict" ? (
        <div className="grid gap-4 md:grid-cols-2">
          <pre className="overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-950 p-4 font-mono text-sm">{drill.code}</pre>
          <textarea
            autoFocus
            value={answer}
            disabled={!!outcome}
            onChange={(e) => setAnswer(e.target.value)}
            placeholder="Output esatto, riga per riga"
            className="min-h-40 rounded-xl border border-zinc-700 bg-zinc-950 p-4 font-mono text-sm outline-none focus:border-indigo-500"
          />
        </div>
      ) : (
        <div className="h-80 overflow-hidden rounded-xl border border-zinc-800">
          <CodeEditor value={code} onChange={setCode} language={track.language} issues={outcome?.review?.issues ?? []} />
        </div>
      )}

      {error && <ErrorBox>{error}</ErrorBox>}

      {!outcome && !selfGrade && (
        <div className="flex gap-2">
          <Button loading={busy} onClick={() => void verify()}>
            <CheckCircle2 className="h-4 w-4" /> Verifica <span className="text-xs opacity-70">(Ctrl+Invio)</span>
          </Button>
          <Button variant="ghost" disabled={busy} onClick={skip}>
            <SkipForward className="h-4 w-4" /> Non lo so
          </Button>
        </div>
      )}

      {selfGrade && !outcome && (
        <Card className="space-y-3">
          <p className="text-sm text-zinc-400">Confronta il tuo codice con la soluzione qui sotto: com&apos;è andata?</p>
          <div className="flex gap-2">
            <Button variant="success" onClick={() => record(1, selfGrade.timeSec)}>
              Giusto
            </Button>
            <Button variant="secondary" onClick={() => record(0.5, selfGrade.timeSec)}>
              Quasi
            </Button>
            <Button variant="danger" onClick={() => record(0, selfGrade.timeSec)}>
              Sbagliato
            </Button>
          </div>
        </Card>
      )}

      {outcome && (
        <Card className="space-y-3">
          <div className={clsx("flex items-center gap-2 font-medium", outcome.score >= 0.8 ? "text-emerald-300" : outcome.score >= 0.4 ? "text-amber-300" : "text-red-300")}>
            {outcome.score >= 0.8 ? <CheckCircle2 className="h-5 w-5" /> : <XCircle className="h-5 w-5" />}
            {outcome.score >= 0.8 ? "Giusto" : outcome.score >= 0.4 ? "Quasi" : "Non ancora"}
            <span className="text-sm font-normal text-zinc-400">
              · {fmt(outcome.timeSec)}{" "}
              {outcome.score >= 0.8 && (outcome.timeSec <= drill.targetSec ? "— nei tempi!" : `— obiettivo ${fmt(drill.targetSec)}`)}
            </span>
          </div>
          {outcome.review && <p className="text-sm text-zinc-300">{outcome.review.summary}</p>}
          {drill.kind === "predict" && outcome.score < 1 && (
            <div className="text-sm">
              <div className="text-zinc-500">Output corretto:</div>
              <pre className="mt-1 rounded-lg bg-zinc-950 p-3 font-mono">{drill.expected}</pre>
            </div>
          )}
          {drill.explanation && <p className="text-sm text-zinc-400">{drill.explanation}</p>}
          {drill.kind !== "predict" && !showSolution && (
            <Button size="sm" variant="ghost" onClick={() => setShowSolution(true)}>
              <Eye className="h-3.5 w-3.5" /> Soluzione di riferimento
            </Button>
          )}
          <div>
            <Button onClick={next}>
              {idx + 1 < queue.length ? "Avanti" : "Fine sessione"} <span className="text-xs opacity-70">(Ctrl+Invio)</span>
            </Button>
          </div>
        </Card>
      )}

      {showSolution && drill.kind !== "predict" && (
        <pre className="overflow-x-auto rounded-xl border border-emerald-900 bg-zinc-950 p-4 font-mono text-sm">{drill.expected}</pre>
      )}
    </div>
  );
}
