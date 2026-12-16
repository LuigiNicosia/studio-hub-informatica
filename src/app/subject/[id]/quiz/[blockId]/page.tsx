"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import clsx from "clsx";
import { CheckCircle2, ClipboardList, History, RefreshCw, Sparkles, Trophy, XCircle } from "lucide-react";
import { findSubject, useStore } from "@/lib/store";
import { generateQuiz, gradeQuiz } from "@/lib/ai/client";
import { blockProgress } from "@/lib/progress";
import type { Confidence, QuizAttempt, QuizQuestion } from "@/lib/types";
import { CONFIDENCE_LABEL, isOverconfident, missingConfidence } from "@/lib/confidence";
import ConfidencePicker from "@/components/ConfidencePicker";
import { QuestionLessonLink, SkillBreakdown } from "@/components/QuestionInsights";
import { formatDate, uid, nowIso } from "@/lib/utils";
import { cardsFromErrors } from "@/lib/srs";
import { coreQuestions } from "@/lib/scope";
import { OfflineNotice } from "@/components/AIStatusIndicator";
import { Badge, Button, Card, ErrorBox, ProgressBar } from "@/components/ui";

const TYPE_LABEL: Record<QuizQuestion["type"], string> = {
  multiple: "Scelta multipla",
  short: "Risposta breve",
  open: "Risposta aperta",
  "code-output": "Analisi di codice",
};

const GRADER_LABEL = { auto: "correzione automatica", ai: "corretta dall'AI", "offline-heuristic": "stima offline" } as const;

type Phase = "intro" | "taking" | "result";

export default function QuizPage() {
  const { id, blockId } = useParams<{ id: string; blockId: string }>();
  const subject = useStore((s) => findSubject(s.subjects, id));
  const settings = useStore((s) => s.settings);
  const aiOnline = useStore((s) => s.ai.online);
  const updateBlock = useStore((s) => s.updateBlock);
  const addAttempt = useStore((s) => s.addAttempt);
  const addFlashcards = useStore((s) => s.addFlashcards);
  const [newCards, setNewCards] = useState(0);

  const [phase, setPhase] = useState<Phase>("intro");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [confidence, setConfidence] = useState<Record<string, Confidence>>({});
  const [viewAttempt, setViewAttempt] = useState<QuizAttempt | null>(null);
  const [busy, setBusy] = useState<"generate" | "grade" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [gradeWarning, setGradeWarning] = useState<string | null>(null);

  useEffect(() => {
    setPhase("intro");
    setAnswers({});
    setConfidence({});
    setViewAttempt(null);
    setError(null);
  }, [blockId]);

  const block = subject?.blocks.find((b) => b.id === blockId);
  if (!subject || !block) return <div className="p-10 text-zinc-400">Esamino non trovato.</div>;

  const bp = blockProgress(block, subject.mode);
  // Le domande su lezioni segnate "extra" non si svolgono, ma restano leggibili nello storico
  const questions = block.quiz ? coreQuestions(subject, block.quiz.questions) : [];
  const quiz = block.quiz && questions.length ? { ...block.quiz, questions } : undefined;

  async function generate() {
    if (!subject || !block) return;
    if (quiz && !confirm("Generare un nuovo esamino? Le domande attuali saranno sostituite (lo storico resta).")) return;
    setBusy("generate");
    setError(null);
    try {
      const q = await generateQuiz(settings, subject, block);
      updateBlock(subject.id, block.id, (b) => ({ ...b, quiz: q }));
      setPhase("intro");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function submit() {
    if (!subject || !block || !quiz) return;
    if (missingConfidence(quiz.questions, confidence)) return;
    const unanswered = quiz.questions.filter((q) => !(answers[q.id] ?? "").trim()).length;
    if (unanswered && !confirm(`Ci sono ${unanswered} domande senza risposta. Consegnare comunque?`)) return;
    setBusy("grade");
    setError(null);
    setGradeWarning(null);
    try {
      const { results, aiError } = await gradeQuiz(settings, subject.mode, quiz, answers, aiOnline);
      const totalPoints = quiz.questions.reduce((s, q) => s + q.points, 0);
      const earned = quiz.questions.reduce((s, q, i) => s + results[i].score * q.points, 0);
      const score = totalPoints ? Math.round((earned / totalPoints) * 100) : 0;
      const attempt: QuizAttempt = {
        id: uid("att"),
        date: nowIso(),
        answers: { ...answers },
        results,
        score,
        passed: score >= quiz.passThreshold * 100,
        confidence: { ...confidence },
      };
      addAttempt(subject.id, block.id, attempt);
      // Ogni errore diventa una flashcard da ripassare
      const cards = cardsFromErrors(subject, quiz.questions, results, confidence);
      addFlashcards(subject.id, cards);
      setNewCards(cards.length);
      setViewAttempt(attempt);
      setPhase("result");
      if (aiError) setGradeWarning(`Correzione AI non riuscita (${aiError}): le risposte aperte sono state stimate offline.`);
      else if (results.some((r) => r.gradedBy === "offline-heuristic"))
        setGradeWarning("Motore AI non attivo: le risposte aperte sono state valutate con una stima offline per parole chiave. Confrontale con le risposte di riferimento.");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const questionById = (qid: string) => block.quiz?.questions.find((q) => q.id === qid);

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-8">
      <div>
        <div className="text-xs text-zinc-500">
          <Link href={`/subject/${subject.id}`} className="hover:text-zinc-300">
            {subject.name}
          </Link>{" "}
          › {block.title}
        </div>
        <h1 className="mt-1 flex items-center gap-2 text-2xl font-semibold">
          <Trophy className="h-6 w-6 text-amber-400" /> Esamino: {block.title}
        </h1>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-zinc-400">
          <span>
            Lezioni completate {bp.lessonsDone}/{bp.lessonsTotal}
          </span>
          {bp.quizPassed ? <Badge tone="green">Superato</Badge> : <Badge>Non ancora superato</Badge>}
          {bp.bestScore !== null && <Badge tone="indigo">Miglior punteggio {bp.bestScore}%</Badge>}
        </div>
      </div>

      {error && <ErrorBox>{error}</ErrorBox>}

      {/* ---------- Nessun esamino ---------- */}
      {!quiz && bp.optional && (
        <Card className="text-center text-sm text-zinc-400">
          Questo blocco contiene solo approfondimenti extra: l&apos;esamino non serve per completare il programma.
        </Card>
      )}
      {!quiz && !bp.optional && (
        <Card className="space-y-4 text-center">
          <ClipboardList className="mx-auto h-8 w-8 text-indigo-400" />
          <p className="text-zinc-300">L&apos;esamino di questo blocco non è ancora stato generato.</p>
          <OfflineNotice action="la generazione dell'esamino" />
          <Button disabled={!aiOnline} loading={busy === "generate"} onClick={generate}>
            <Sparkles className="h-4 w-4" /> Genera esamino
          </Button>
        </Card>
      )}

      {/* ---------- Intro ---------- */}
      {quiz && phase === "intro" && (
        <Card className="space-y-4">
          <p className="text-zinc-300">
            {quiz.questions.length} domande miste ({[...new Set(quiz.questions.map((q) => TYPE_LABEL[q.type]))].join(", ")}). Soglia di
            superamento: <strong>{Math.round(quiz.passThreshold * 100)}%</strong>.
          </p>
          {bp.lessonsDone < bp.lessonsTotal && (
            <p className="text-sm text-amber-300">
              Consiglio: completa prima tutte le lezioni del blocco ({bp.lessonsTotal - bp.lessonsDone} mancanti), ma puoi provarlo anche subito.
            </p>
          )}
          {!aiOnline && (
            <p className="text-sm text-zinc-400">
              Motore AI non attivo: scelta multipla e analisi di codice saranno corrette automaticamente, le risposte aperte con una stima offline.
            </p>
          )}
          <div className="flex gap-2">
            <Button
              onClick={() => {
                setAnswers({});
                setConfidence({});
                setPhase("taking");
              }}
            >
              Inizia l&apos;esamino
            </Button>
            <Button variant="secondary" disabled={!aiOnline} loading={busy === "generate"} onClick={generate}>
              <RefreshCw className="h-4 w-4" /> Nuove domande
            </Button>
          </div>
        </Card>
      )}

      {/* ---------- Svolgimento ---------- */}
      {quiz && phase === "taking" && (
        <div className="space-y-4">
          {quiz.questions.map((q, i) => (
            <Card key={q.id} className="space-y-3">
              <div className="flex items-center gap-2 text-xs text-zinc-500">
                <span className="font-semibold text-zinc-300">Domanda {i + 1}</span>
                <Badge>{TYPE_LABEL[q.type]}</Badge>
                <span>
                  {q.points} {q.points === 1 ? "punto" : "punti"}
                </span>
              </div>
              <p className="whitespace-pre-wrap text-zinc-100">{q.prompt}</p>
              {q.code && <pre className="overflow-x-auto rounded-lg border border-zinc-800 bg-zinc-950 p-3 font-mono text-sm text-zinc-200">{q.code}</pre>}
              {q.type === "multiple" ? (
                <div className="space-y-2">
                  {q.options?.map((opt, oi) => (
                    <label
                      key={oi}
                      className={clsx(
                        "flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-sm",
                        answers[q.id] === String(oi) ? "border-indigo-500 bg-indigo-950/40" : "border-zinc-800 hover:border-zinc-700",
                      )}
                    >
                      <input
                        type="radio"
                        name={q.id}
                        checked={answers[q.id] === String(oi)}
                        onChange={() => setAnswers((a) => ({ ...a, [q.id]: String(oi) }))}
                        className="accent-indigo-500"
                      />
                      {opt}
                    </label>
                  ))}
                </div>
              ) : q.type === "short" ? (
                <input
                  value={answers[q.id] ?? ""}
                  onChange={(e) => setAnswers((a) => ({ ...a, [q.id]: e.target.value }))}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                  placeholder="La tua risposta"
                />
              ) : (
                <textarea
                  value={answers[q.id] ?? ""}
                  onChange={(e) => setAnswers((a) => ({ ...a, [q.id]: e.target.value }))}
                  rows={q.type === "open" ? 5 : 3}
                  className={clsx(
                    "w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm outline-none focus:border-indigo-500",
                    q.type === "code-output" && "font-mono",
                  )}
                  placeholder={q.type === "code-output" ? "Output esatto / comportamento" : "Argomenta la tua risposta"}
                />
              )}
              <ConfidencePicker value={confidence[q.id]} onChange={(c) => setConfidence((m) => ({ ...m, [q.id]: c }))} />
            </Card>
          ))}
          <div className="flex items-center justify-end gap-2">
            {missingConfidence(quiz.questions, confidence) > 0 && (
              <span className="mr-auto text-sm text-amber-300">
                Per consegnare indica quanto sei sicuro: {missingConfidence(quiz.questions, confidence) === 1 ? "manca 1 domanda" : `mancano ${missingConfidence(quiz.questions, confidence)} domande`}.
              </span>
            )}
            <Button variant="ghost" onClick={() => setPhase("intro")}>
              Annulla
            </Button>
            <Button loading={busy === "grade"} disabled={missingConfidence(quiz.questions, confidence) > 0} onClick={submit}>
              {busy === "grade" ? "Correzione in corso…" : "Consegna"}
            </Button>
          </div>
        </div>
      )}

      {/* ---------- Risultato ---------- */}
      {phase === "result" && viewAttempt && (
        <div className="space-y-4">
          <Card className="space-y-3">
            <div className="flex items-center gap-4">
              <div className={clsx("text-4xl font-bold tabular-nums", viewAttempt.passed ? "text-emerald-400" : "text-red-400")}>
                {viewAttempt.score}%
              </div>
              <div>
                <div className="font-semibold">{viewAttempt.passed ? "Esamino superato!" : "Esamino non superato"}</div>
                <div className="text-sm text-zinc-400">
                  {viewAttempt.results.filter((r) => r.correct).length}/{viewAttempt.results.length} risposte corrette ·{" "}
                  {formatDate(viewAttempt.date)}
                </div>
              </div>
            </div>
            <ProgressBar percent={viewAttempt.score} />
            {block.quiz && <SkillBreakdown questions={block.quiz.questions} results={viewAttempt.results} />}
            {gradeWarning && <p className="text-sm text-amber-300">{gradeWarning}</p>}
            {newCards > 0 && (
              <p className="text-sm text-indigo-300">
                {newCards} {newCards === 1 ? "errore è diventato una flashcard" : "errori sono diventati flashcard"} da ripassare:{" "}
                <Link href={`/subject/${subject.id}/flashcards`} className="underline">
                  vai al ripasso
                </Link>
              </p>
            )}
          </Card>

          {viewAttempt.results.map((r, i) => {
            const q = questionById(r.questionId);
            if (!q) return null;
            const ans = viewAttempt.answers[q.id] ?? "";
            return (
              <Card key={r.questionId} className={clsx("space-y-2", r.correct ? "border-emerald-900/60" : "border-red-900/60")}>
                <div className="flex items-center gap-2 text-sm">
                  {r.correct ? <CheckCircle2 className="h-4 w-4 text-emerald-400" /> : <XCircle className="h-4 w-4 text-red-400" />}
                  <span className="font-medium">Domanda {i + 1}</span>
                  <Badge>{TYPE_LABEL[q.type]}</Badge>
                  <span className="text-xs text-zinc-500">
                    {Math.round(r.score * 100)}% · {GRADER_LABEL[r.gradedBy]}
                    {viewAttempt.confidence?.[q.id] && ` · ${CONFIDENCE_LABEL[viewAttempt.confidence[q.id]]}`}
                  </span>
                  {isOverconfident(r, viewAttempt.confidence) && <Badge tone="red">Pensavi di saperlo</Badge>}
                </div>
                <p className="whitespace-pre-wrap text-sm text-zinc-200">{q.prompt}</p>
                {q.code && <pre className="overflow-x-auto rounded-lg bg-zinc-950 p-2 font-mono text-xs">{q.code}</pre>}
                <div className="text-sm">
                  <span className="text-zinc-500">La tua risposta: </span>
                  <span className="whitespace-pre-wrap">{q.type === "multiple" ? (q.options?.[Number(ans)] ?? "—") : ans || "—"}</span>
                </div>
                {!r.correct && (
                  <div className="rounded-lg bg-zinc-950 p-3 text-sm">
                    <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Risposta di riferimento</div>
                    <p className="mt-1 whitespace-pre-wrap text-zinc-200">{q.expected}</p>
                  </div>
                )}
                <p className="text-sm text-zinc-400">{r.feedback}</p>
                {!r.correct && q.explanation && r.gradedBy !== "auto" && <p className="text-sm text-zinc-500">Spiegazione: {q.explanation}</p>}
                {!r.correct && <QuestionLessonLink subject={subject} question={q} />}
              </Card>
            );
          })}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setPhase("intro")}>
              Torna all&apos;esamino
            </Button>
          </div>
        </div>
      )}

      {/* ---------- Storico ---------- */}
      {block.attempts.length > 0 && phase !== "taking" && (
        <Card>
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
            <History className="h-4 w-4" /> Storico tentativi
          </div>
          <ul className="divide-y divide-zinc-800">
            {[...block.attempts].reverse().map((a) => (
              <li key={a.id} className="flex items-center justify-between py-2 text-sm">
                <span className="text-zinc-400">{formatDate(a.date)}</span>
                <span className="flex items-center gap-3">
                  <span className={clsx("font-semibold tabular-nums", a.passed ? "text-emerald-400" : "text-red-400")}>{a.score}%</span>
                  {block.quiz && a.results.every((r) => questionById(r.questionId)) && (
                    <button
                      className="text-xs text-indigo-300 hover:underline"
                      onClick={() => {
                        setViewAttempt(a);
                        setGradeWarning(null);
                        setPhase("result");
                      }}
                    >
                      Dettagli
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
