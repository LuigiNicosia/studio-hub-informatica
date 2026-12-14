"use client";

import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { SplitHandle, leftPaneStyle, useSplit } from "./Split";
import {
  AlertTriangle,
  CheckCircle2,
  CircleDashed,
  CircleHelp,
  Clock,
  Eye,
  EyeOff,
  History,
  Layers,
  PenLine,
  RotateCcw,
  Sparkles,
  ThumbsUp,
  XCircle,
  NotebookPen,
} from "lucide-react";
import { useStore } from "@/lib/store";
import { cardsFromRecall, evaluateRecall, gradeFollowUp } from "@/lib/ai/client";
import { formatDate, nowIso, uid } from "@/lib/utils";
import type { Lesson, RecallAttempt, RecallStatus, Subject } from "@/lib/types";
import Markdown from "./Markdown";
import Link from "next/link";
import { SUMMARY_PASS_SCORE, passedRecall } from "@/lib/summary";
import { Badge, Button, Card, ErrorBox } from "./ui";

const STATUS: Record<RecallStatus, { label: string; Icon: typeof CheckCircle2; cls: string }> = {
  ok: { label: "Capito", Icon: CheckCircle2, cls: "text-emerald-400" },
  partial: { label: "In parte", Icon: CircleDashed, cls: "text-amber-400" },
  missing: { label: "Manca", Icon: CircleHelp, cls: "text-zinc-500" },
  wrong: { label: "Sbagliato", Icon: XCircle, cls: "text-red-400" },
};

const GUIDE = [
  "Che cos'è, con parole tue",
  "Perché funziona / a cosa serve",
  "Come si usa: i passaggi",
  "Un esempio tuo",
  "Errori tipici e casi limite",
];

const fmt = (sec: number) => (sec < 60 ? `${sec}s` : `${Math.floor(sec / 60)}m ${String(sec % 60).padStart(2, "0")}s`);
const scoreTone = (s: number) => (s >= 85 ? "text-emerald-400" : s >= 65 ? "text-amber-300" : "text-red-400");
const draftKey = (lessonId: string) => `studio-hub:recall-draft:${lessonId}`;

/**
 * "Spiegalo tu": la lezione sparisce, lo studente scrive ciò che ha capito
 * (potendo sbirciare gli appunti, che vengono contati) e l'AI valuta la logica.
 */
export default function RecallView({ subject, lesson, onExit }: { subject: Subject; lesson: Lesson; onExit: () => void }) {
  const settings = useStore((s) => s.settings);
  const aiOnline = useStore((s) => s.ai.online);
  const updateLesson = useStore((s) => s.updateLesson);
  const addFlashcards = useStore((s) => s.addFlashcards);

  const saveState = useStore((s) => s.saveState);
  // La bozza vive nei dati dell'app (data/db.json); quella vecchia nel browser serve solo da ripiego.
  const [text, setText] = useState(
    () => lesson.recallDraft?.text ?? (typeof window !== "undefined" ? (localStorage.getItem(draftKey(lesson.id)) ?? "") : ""),
  );
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(lesson.recallDraft?.updatedAt ?? null);
  const draftTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [peeking, setPeeking] = useState(false);
  const split = useSplit("recall", 0.55);
  const [peeks, setPeeks] = useState(0);
  const [peekSec, setPeekSec] = useState(0);
  const [startedAt, setStartedAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [fuAnswer, setFuAnswer] = useState("");
  const [fuBusy, setFuBusy] = useState(false);
  const [cardsAdded, setCardsAdded] = useState(0);
  const [showHistory, setShowHistory] = useState(false);
  const peekStart = useRef<number | null>(null);

  const history = lesson.recalls ?? [];
  const attempt = attemptId ? history.find((a) => a.id === attemptId) : undefined;
  const content = lesson.content;

  useEffect(() => {
    if (attempt) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [attempt]);

  // Salvataggio mentre scrivi: dopo mezzo secondo di pausa la bozza va nei dati dell'app.
  function saveDraft(value: string) {
    const at = nowIso();
    updateLesson(subject.id, lesson.id, (l) => ({ ...l, recallDraft: value.trim() ? { text: value, updatedAt: at } : undefined }));
    setDraftSavedAt(value.trim() ? at : null);
    localStorage.removeItem(draftKey(lesson.id));
  }
  function onTextChange(value: string) {
    setText(value);
    if (draftTimer.current) clearTimeout(draftTimer.current);
    draftTimer.current = setTimeout(() => {
      draftTimer.current = null;
      saveDraft(value);
    }, 500);
  }
  // Uscendo dalla schermata (o cambiando lezione) si salva subito quello che resta in sospeso.
  const flushRef = useRef<() => void>(() => {});
  flushRef.current = () => {
    if (draftTimer.current) {
      clearTimeout(draftTimer.current);
      draftTimer.current = null;
      saveDraft(text);
    }
  };
  useEffect(() => () => flushRef.current(), []);

  function closePeek(): number {
    if (peekStart.current === null) return peekSec;
    const total = peekSec + Math.round((Date.now() - peekStart.current) / 1000);
    peekStart.current = null;
    setPeekSec(total);
    return total;
  }

  function togglePeek() {
    if (peeking) {
      closePeek();
      setPeeking(false);
    } else {
      peekStart.current = Date.now();
      setPeeks((n) => n + 1);
      setPeeking(true);
    }
  }

  async function submit() {
    const totalPeek = closePeek();
    setPeeking(false);
    setBusy(true);
    setError(null);
    try {
      const { result, aiError } = await evaluateRecall(settings, subject, lesson, text.trim(), peeks, aiOnline);
      if (aiError) setError(`Valutazione AI non riuscita, uso la stima offline: ${aiError}`);
      const a: RecallAttempt = {
        id: uid("rc"),
        date: nowIso(),
        text: text.trim(),
        peeks,
        peekSec: totalPeek,
        durationSec: Math.round((Date.now() - startedAt) / 1000),
        result,
      };
      if (draftTimer.current) clearTimeout(draftTimer.current);
      draftTimer.current = null;
      // il testo diventa un tentativo valutato: la bozza non serve più
      updateLesson(subject.id, lesson.id, (l) => ({ ...l, recalls: [...(l.recalls ?? []), a], recallDraft: undefined }));
      setDraftSavedAt(null);
      const known = new Set((subject.flashcards ?? []).map((c) => c.sourceRef));
      const cards = cardsFromRecall(lesson, result).filter((c) => !known.has(c.sourceRef));
      addFlashcards(subject.id, cards);
      setCardsAdded(cards.length);
      setAttemptId(a.id);
      localStorage.removeItem(draftKey(lesson.id));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function answerFollowUp() {
    if (!attempt?.result.followUp) return;
    setFuBusy(true);
    try {
      const r = await gradeFollowUp(settings, subject.mode, attempt.result.followUp, fuAnswer, aiOnline);
      updateLesson(subject.id, lesson.id, (l) => ({
        ...l,
        recalls: (l.recalls ?? []).map((x) => (x.id === attempt.id ? { ...x, followUpAnswer: fuAnswer, followUpResult: r } : x)),
      }));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setFuBusy(false);
    }
  }

  function restart() {
    setAttemptId(null);
    setText("");
    setPeeks(0);
    setPeekSec(0);
    setFuAnswer("");
    setCardsAdded(0);
    setError(null);
    setStartedAt(Date.now());
    setNow(Date.now());
  }

  const elapsed = Math.round((now - startedAt) / 1000);
  const livePeek = peekSec + (peeking && peekStart.current ? Math.round((now - peekStart.current) / 1000) : 0);
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;

  const historyList = history.length > 0 && (
    <Card className="space-y-2">
      <button className="flex w-full items-center gap-2 text-sm font-semibold" onClick={() => setShowHistory((v) => !v)}>
        <History className="h-4 w-4 text-zinc-400" /> I tuoi tentativi ({history.length})
        <span className="ml-auto flex items-end gap-1">
          {history.slice(-10).map((h) => (
            <span
              key={h.id}
              title={`${h.result.score}%`}
              className={clsx("w-1.5 rounded-sm", h.result.score >= 85 ? "bg-emerald-500" : h.result.score >= 65 ? "bg-amber-500" : "bg-red-500")}
              style={{ height: `${Math.max(4, h.result.score / 5)}px` }}
            />
          ))}
        </span>
      </button>
      {showHistory && (
        <ul className="divide-y divide-zinc-800 text-sm">
          {[...history].reverse().map((h) => (
            <li key={h.id} className="flex items-center gap-3 py-2">
              <span className={clsx("w-12 font-semibold tabular-nums", scoreTone(h.result.score))}>{h.result.score}%</span>
              <span className="flex-1 text-zinc-400">{formatDate(h.date)}</span>
              <span className="text-xs text-zinc-500">
                {h.peeks === 0 ? "senza appunti" : `${h.peeks} sbirciate · ${fmt(h.peekSec)}`} · {fmt(h.durationSec)}
              </span>
              {h.id !== attemptId && (
                <button className="text-xs text-indigo-300 hover:underline" onClick={() => setAttemptId(h.id)}>
                  Rivedi
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );

  // ---------- risultato ----------
  if (attempt) {
    const r = attempt.result;
    return (
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-4xl space-y-4 p-6">
          {error && <ErrorBox>{error}</ErrorBox>}
          <Card className="flex flex-wrap items-center gap-6">
            <div className={clsx("text-5xl font-bold tabular-nums", scoreTone(r.score))}>{r.score}%</div>
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-sm text-zinc-200">{r.summary}</p>
              <p className="text-xs text-zinc-500">
                {attempt.peeks === 0 ? "Scritto senza guardare gli appunti 👏" : `Appunti aperti ${attempt.peeks} ${attempt.peeks === 1 ? "volta" : "volte"} (${fmt(attempt.peekSec)})`} ·
                tempo {fmt(attempt.durationSec)}
                {r.gradedBy === "offline-heuristic" && " · stima offline"}
              </p>
            </div>
          </Card>

          <div
            className={clsx(
              "flex flex-wrap items-center gap-2 rounded-lg border px-4 py-2.5 text-sm",
              passedRecall(attempt) ? "border-emerald-800/60 bg-emerald-950/30 text-emerald-200" : "border-zinc-800 bg-zinc-900/60 text-zinc-400",
            )}
          >
            <NotebookPen className="h-4 w-4 shrink-0" />
            <span className="flex-1">
              {passedRecall(attempt)
                ? "Revisione superata: questo testo è ora la voce della lezione nel tuo riassunto a parole mie."
                : r.gradedBy === "ai"
                  ? `Per entrare nel riassunto serve almeno ${SUMMARY_PASS_SCORE}%: correggi i punti segnalati e riprova.`
                  : "La stima offline non basta per il riassunto: serve la revisione dell'AI."}
            </span>
            <Link href="/summary" className="font-medium underline-offset-2 hover:underline">
              Apri il riassunto →
            </Link>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Card className="space-y-2">
              <h3 className="font-semibold">Concetti</h3>
              <ul className="space-y-2">
                {r.concepts.map((c, i) => {
                  const st = STATUS[c.status];
                  return (
                    <li key={i} className="flex gap-2 text-sm">
                      <st.Icon className={clsx("mt-0.5 h-4 w-4 shrink-0", st.cls)} />
                      <div>
                        <span className="font-medium">{c.concept}</span> <span className={clsx("text-xs", st.cls)}>· {st.label}</span>
                        {c.comment && <p className="text-zinc-400">{c.comment}</p>}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Card>

            <div className="space-y-4">
              {r.misconceptions.length > 0 && (
                <Card className="space-y-3 border-red-900/60">
                  <h3 className="flex items-center gap-2 font-semibold">
                    <AlertTriangle className="h-4 w-4 text-red-400" /> Errori nella tua spiegazione
                  </h3>
                  {r.misconceptions.map((m, i) => (
                    <div key={i} className="space-y-1 text-sm">
                      {m.quote && <p className="rounded bg-red-950/40 px-2 py-1 text-red-200 line-through decoration-red-400/60">{m.quote}</p>}
                      <p className="text-zinc-300">→ {m.correction}</p>
                    </div>
                  ))}
                </Card>
              )}
              {r.strengths.length > 0 && (
                <Card className="space-y-2">
                  <h3 className="flex items-center gap-2 font-semibold">
                    <ThumbsUp className="h-4 w-4 text-emerald-400" /> Fatto bene
                  </h3>
                  <ul className="list-disc space-y-1 pl-5 text-sm text-zinc-300">
                    {r.strengths.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </Card>
              )}
              {cardsAdded > 0 && (
                <p className="flex items-center gap-2 text-sm text-indigo-300">
                  <Layers className="h-4 w-4" /> {cardsAdded} flashcard create dai tuoi errori: torneranno nel ripasso.
                </p>
              )}
            </div>
          </div>

          {r.followUp && (
            <Card className="space-y-3">
              <h3 className="flex items-center gap-2 font-semibold">
                <CircleHelp className="h-4 w-4 text-indigo-400" /> Domanda di verifica
              </h3>
              <p className="text-sm text-zinc-200">{r.followUp.question}</p>
              {attempt.followUpResult ? (
                <div className="space-y-2 text-sm">
                  <p className="whitespace-pre-wrap rounded-lg bg-zinc-950 px-3 py-2 text-zinc-300">{attempt.followUpAnswer}</p>
                  <p className={clsx("font-medium", attempt.followUpResult.score >= 0.6 ? "text-emerald-300" : "text-red-300")}>
                    {Math.round(attempt.followUpResult.score * 100)}% — {attempt.followUpResult.feedback}
                  </p>
                  <details className="text-zinc-400">
                    <summary className="cursor-pointer">Risposta di riferimento</summary>
                    <p className="mt-1 whitespace-pre-wrap">{r.followUp.expected}</p>
                  </details>
                </div>
              ) : (
                <>
                  <textarea
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                    rows={4}
                    placeholder="Ragiona e rispondi in 2-4 frasi"
                    value={fuAnswer}
                    onChange={(e) => setFuAnswer(e.target.value)}
                  />
                  <Button size="sm" disabled={!fuAnswer.trim()} loading={fuBusy} onClick={answerFollowUp}>
                    Verifica la risposta
                  </Button>
                </>
              )}
            </Card>
          )}

          <details className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4 text-sm">
            <summary className="cursor-pointer font-medium">Il tuo testo</summary>
            <p className="mt-2 whitespace-pre-wrap text-zinc-300">{attempt.text}</p>
          </details>

          <div className="flex flex-wrap gap-2">
            <Button onClick={restart}>
              <RotateCcw className="h-4 w-4" /> Riprova da capo
            </Button>
            <Button variant="secondary" onClick={onExit}>
              Torna alla lezione
            </Button>
          </div>
          {historyList}
        </div>
      </div>
    );
  }

  // ---------- scrittura ----------
  const notesOpen = peeking && !!content;
  return (
    <div ref={split.containerRef} className="flex min-h-0 flex-1">
      <div
        className={clsx("flex min-w-0 flex-col gap-3 overflow-y-auto p-6", notesOpen ? "shrink-0" : "flex-1")}
        style={notesOpen ? leftPaneStyle(split) : undefined}
      >
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="flex items-center gap-2 font-semibold">
            <PenLine className="h-4 w-4 text-indigo-400" /> Spiegalo con parole tue
          </h2>
          <span className="flex items-center gap-1 text-sm tabular-nums text-zinc-400">
            <Clock className="h-3.5 w-3.5" /> {fmt(elapsed)}
          </span>
          <Badge tone={peeks === 0 ? "green" : "amber"}>
            {peeks === 0 ? "senza appunti" : `${peeks} ${peeks === 1 ? "sbirciata" : "sbirciate"} · ${fmt(livePeek)}`}
          </Badge>
          <div className="flex-1" />
          <Button size="sm" variant={peeking ? "primary" : "secondary"} onClick={togglePeek}>
            {peeking ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />} {peeking ? "Chiudi gli appunti" : "Sbircia gli appunti"}
          </Button>
        </div>
        <p className="text-sm text-zinc-400">
          Scrivi tutto quello che hai capito di <strong>{lesson.title}</strong> come se lo spiegassi a un compagno. Prova prima a
          memoria: sbircia solo quando ti blocchi.
        </p>
        <div className="flex flex-wrap gap-1.5">
          {GUIDE.map((g) => (
            <span key={g} className="rounded-md bg-zinc-900 px-2 py-0.5 text-xs text-zinc-500">
              {g}
            </span>
          ))}
        </div>
        <textarea
          autoFocus
          value={text}
          onChange={(e) => onTextChange(e.target.value)}
          placeholder="Inizia a scrivere…"
          className="min-h-72 flex-1 resize-none rounded-xl border border-zinc-800 bg-zinc-900/50 p-4 text-[15px] leading-relaxed outline-none focus:border-indigo-500"
        />
        {error && <ErrorBox>{error}</ErrorBox>}
        <div className="flex flex-wrap items-center gap-3">
          <Button disabled={words < 15 || busy} loading={busy} onClick={submit}>
            <Sparkles className="h-4 w-4" /> {aiOnline ? "Valuta la mia spiegazione" : "Stima offline"}
          </Button>
          <span className="text-xs text-zinc-500">
            {words} parole{words < 15 && " · scrivine almeno 15"} ·{" "}
            {draftTimer.current || saveState === "saving"
              ? "salvataggio…"
              : saveState === "error"
                ? "⚠ salvataggio non riuscito"
                : draftSavedAt
                  ? `salvato alle ${new Date(draftSavedAt).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}`
                  : "si salva mentre scrivi"}
          </span>
        </div>
        {historyList}
      </div>

      {notesOpen && <SplitHandle split={split} leftLabel="il tuo testo" rightLabel="gli appunti" hideButtons />}
      {peeking && content && (
        <aside className="min-w-0 flex-1 overflow-y-auto bg-zinc-950 p-6">
          <div className="mb-3 flex items-center justify-between text-xs uppercase tracking-wider text-amber-300">
            <span className="flex items-center gap-1.5">
              <Eye className="h-3.5 w-3.5" /> Appunti aperti
            </span>
            <span className="tabular-nums">{fmt(livePeek)}</span>
          </div>
          {content.keyPoints.length > 0 && (
            <ul className="mb-4 list-disc space-y-1 rounded-lg bg-zinc-900 p-3 pl-7 text-sm text-zinc-300">
              {content.keyPoints.map((k, i) => (
                <li key={i}>{k}</li>
              ))}
            </ul>
          )}
          <Markdown>{content.markdown}</Markdown>
          {content.exercise && <p className="mt-4 text-sm text-zinc-400">Esercizio: {content.exercise.prompt}</p>}
        </aside>
      )}
    </div>
  );
}
