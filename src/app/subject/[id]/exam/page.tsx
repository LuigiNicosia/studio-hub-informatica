"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { AlarmClock, CheckCircle2, FileText, GraduationCap, Play, Shuffle, Sparkles, XCircle } from "lucide-react";
import { findSubject, useStore } from "@/lib/store";
import { composeOfflineMockExam, generateMockExam, gradeOutOf30, gradeQuiz } from "@/lib/ai/client";
import { cardsFromErrors } from "@/lib/srs";
import { coreQuestions, coreSubject } from "@/lib/scope";
import type { Confidence, MockExam, QuizQuestion, Subject } from "@/lib/types";
import { CONFIDENCE_LABEL, isOverconfident, missingConfidence } from "@/lib/confidence";
import ConfidencePicker from "@/components/ConfidencePicker";
import { QuestionLessonLink, SkillBreakdown } from "@/components/QuestionInsights";
import { formatDate, nowIso } from "@/lib/utils";
import { OfflineNotice } from "@/components/AIStatusIndicator";
import { Badge, Button, Card, ErrorBox } from "@/components/ui";

const TYPE_LABEL: Record<QuizQuestion["type"], string> = {
  multiple: "Scelta multipla",
  short: "Risposta breve",
  open: "Esercizio / risposta aperta",
  "code-output": "Analisi di codice",
};

const input = "w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm outline-none focus:border-indigo-500";

function gradeLabel(g: number) {
  return g >= 31 ? "30 e lode" : `${g}/30`;
}

function fmt(sec: number) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${h ? `${h}:` : ""}${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export default function MockExamPage() {
  const { id } = useParams<{ id: string }>();
  const subject = useStore((s) => findSubject(s.subjects, id));
  const settings = useStore((s) => s.settings);
  const aiOnline = useStore((s) => s.ai.online);
  const updateSubject = useStore((s) => s.updateSubject);
  const addFlashcards = useStore((s) => s.addFlashcards);

  const [questionCount, setQuestionCount] = useState(8);
  const [durationMin, setDurationMin] = useState(90);
  const [busy, setBusy] = useState<"generate" | "grade" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [viewId, setViewId] = useState<string | null>(null);

  const updateMock = useCallback(
    (mockId: string, fn: (m: MockExam) => MockExam) =>
      updateSubject(id, (s) => ({ ...s, mockExams: (s.mockExams ?? []).map((m) => (m.id === mockId ? fn(m) : m)) })),
    [id, updateSubject],
  );

  if (!subject) return <div className="p-10 text-zinc-400">Materia non trovata.</div>;

  const mocks = subject.mockExams ?? [];
  const active = mocks.find((m) => !m.attempt);
  const viewed = mocks.find((m) => m.id === viewId && m.attempt);
  const hasPastExams = subject.materials.some((m) => m.kind === "past-exam");
  const offlinePossible = coreSubject(subject).blocks.some((b) => coreQuestions(subject, b.quiz?.questions ?? []).length > 0);

  async function create(useAI: boolean) {
    if (!subject) return;
    setError(null);
    if (active && !confirm("C'è già una simulazione non consegnata: sostituirla?")) return;
    setBusy("generate");
    try {
      const mock = useAI ? await generateMockExam(settings, subject, { questionCount, durationMin }) : composeOfflineMockExam(subject, { questionCount, durationMin });
      if (!mock || !mock.questions.length) throw new Error("Nessuna domanda disponibile: genera prima gli esamini dei blocchi.");
      updateSubject(subject.id, (s) => ({ ...s, mockExams: [...(s.mockExams ?? []).filter((m) => m.attempt), mock] }));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function submit(mock: MockExam, auto: boolean, finalAnswers: Record<string, string>, confidence: Record<string, Confidence>) {
    if (!subject || busy === "grade") return;
    setBusy("grade");
    setError(null);
    try {
      const answers = finalAnswers;
      const { results } = await gradeQuiz(settings, "exam", { questions: mock.questions, passThreshold: 0.6, generatedAt: mock.createdAt }, answers, aiOnline);
      const total = mock.questions.reduce((n, q) => n + q.points, 0);
      const earned = mock.questions.reduce((n, q, i) => n + results[i].score * q.points, 0);
      const score = total ? Math.round((earned / total) * 100) : 0;
      const grade = gradeOutOf30(score);
      const timeUsedSec = mock.startedAt ? Math.min(mock.durationMin * 60, (Date.now() - new Date(mock.startedAt).getTime()) / 1000) : 0;
      updateMock(mock.id, (m) => ({
        ...m,
        attempt: { finishedAt: nowIso(), results, score, grade, passed: grade >= 18, timeUsedSec: Math.round(timeUsedSec), autoSubmitted: auto, confidence },
      }));
      addFlashcards(subject.id, cardsFromErrors(subject, mock.questions, results, confidence));
      setViewId(mock.id);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-8">
      <div>
        <Link href={`/subject/${subject.id}`} className="text-xs text-zinc-500 hover:text-zinc-300">
          {subject.name}
        </Link>
        <h1 className="mt-1 flex items-center gap-2 text-2xl font-semibold">
          <GraduationCap className="h-6 w-6 text-rose-400" /> Simulazione d&apos;esame
        </h1>
        <p className="mt-1 text-sm text-zinc-400">
          Un esame completo su tutta la materia, a tempo{hasPastExams ? ", nello stile dei testi d'esame del docente che hai caricato" : ""}. Allo scadere
          viene consegnato in automatico. Gli errori diventano flashcard.
        </p>
      </div>

      {error && <ErrorBox>{error}</ErrorBox>}

      {viewed ? (
        <MockResult subject={subject} mock={viewed} onBack={() => setViewId(null)} />
      ) : active ? (
        <MockRunner
          mock={active}
          busy={busy === "grade"}
          onStart={() => updateMock(active.id, (m) => ({ ...m, startedAt: nowIso(), draft: m.draft ?? {} }))}
          onDraft={(draft, draftConfidence) => updateMock(active.id, (m) => ({ ...m, draft, draftConfidence }))}
          onSubmit={(auto, answers, confidence) => void submit(active, auto, answers, confidence)}
          onDiscard={() =>
            confirm("Eliminare questa simulazione?") &&
            updateSubject(subject.id, (s) => ({ ...s, mockExams: (s.mockExams ?? []).filter((m) => m.id !== active.id) }))
          }
        />
      ) : (
        <Card className="space-y-4">
          <h2 className="font-semibold">Nuova simulazione</h2>
          {!hasPastExams && (
            <p className="text-sm text-amber-300">
              Non hai caricato testi d&apos;esame passati: la simulazione sarà realistica ma non calibrata sul tuo docente.
            </p>
          )}
          <div className="grid gap-4 md:grid-cols-2">
            <label className="space-y-1 text-sm">
              <span className="text-zinc-400">Numero di domande / esercizi</span>
              <input type="number" min={3} max={30} className={input} value={questionCount} onChange={(e) => setQuestionCount(Number(e.target.value))} />
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-zinc-400">Durata (minuti)</span>
              <input type="number" min={10} max={240} step={5} className={input} value={durationMin} onChange={(e) => setDurationMin(Number(e.target.value))} />
            </label>
          </div>
          <OfflineNotice action="la generazione della simulazione con l'AI" />
          <div className="flex flex-wrap gap-2">
            <Button disabled={!aiOnline} loading={busy === "generate"} onClick={() => void create(true)}>
              <Sparkles className="h-4 w-4" /> {busy === "generate" ? "Preparo l'esame…" : "Genera con AI"}
            </Button>
            <Button variant="secondary" disabled={!offlinePossible || !!busy} onClick={() => void create(false)} title="Usa le domande degli esamini già generati">
              <Shuffle className="h-4 w-4" /> Componi dagli esamini (offline)
            </Button>
          </div>
        </Card>
      )}

      {mocks.some((m) => m.attempt) && !viewed && (
        <Card>
          <h2 className="mb-3 font-semibold">Storico simulazioni</h2>
          <ul className="divide-y divide-zinc-800">
            {[...mocks]
              .filter((m) => m.attempt)
              .reverse()
              .map((m) => (
                <li key={m.id} className="flex items-center justify-between py-2 text-sm">
                  <span className="text-zinc-400">
                    {formatDate(m.attempt!.finishedAt)} · {m.questions.length} domande · {fmt(m.attempt!.timeUsedSec)}
                    {m.attempt!.autoSubmitted && " · consegnata allo scadere"}
                  </span>
                  <span className="flex items-center gap-3">
                    <span className={clsx("font-semibold", m.attempt!.passed ? "text-emerald-400" : "text-red-400")}>{gradeLabel(m.attempt!.grade)}</span>
                    <button className="text-xs text-indigo-300 hover:underline" onClick={() => setViewId(m.id)}>
                      Dettagli
                    </button>
                  </span>
                </li>
              ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

// ---------- Svolgimento a tempo ----------

function MockRunner({
  mock,
  busy,
  onStart,
  onDraft,
  onSubmit,
  onDiscard,
}: {
  mock: MockExam;
  busy: boolean;
  onStart: () => void;
  onDraft: (d: Record<string, string>, c: Record<string, Confidence>) => void;
  onSubmit: (auto: boolean, answers: Record<string, string>, confidence: Record<string, Confidence>) => void;
  onDiscard: () => void;
}) {
  const [answers, setAnswers] = useState<Record<string, string>>(mock.draft ?? {});
  const [confidence, setConfidence] = useState<Record<string, Confidence>>(mock.draftConfidence ?? {});
  const missing = missingConfidence(mock.questions, confidence);
  const [now, setNow] = useState(() => Date.now());
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const submitted = useRef(false);

  const endsAt = mock.startedAt ? new Date(mock.startedAt).getTime() + mock.durationMin * 60_000 : null;
  const remaining = endsAt ? (endsAt - now) / 1000 : mock.durationMin * 60;

  useEffect(() => {
    if (!mock.startedAt) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [mock.startedAt]);

  // Allo scadere: consegna automatica (una sola volta)
  useEffect(() => {
    if (endsAt && remaining <= 0 && !submitted.current) {
      submitted.current = true;
      if (saveTimer.current) clearTimeout(saveTimer.current);
      onDraft(answers, confidence);
      onSubmit(true, answers, confidence);
    }
  }, [endsAt, remaining, answers, confidence, onDraft, onSubmit]);

  const saveDraft = (a: Record<string, string>, c: Record<string, Confidence>) => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => onDraft(a, c), 800);
  };
  const setAnswer = (qid: string, value: string) => {
    const next = { ...answers, [qid]: value };
    setAnswers(next);
    saveDraft(next, confidence);
  };
  const setSure = (qid: string, value: Confidence) => {
    const next = { ...confidence, [qid]: value };
    setConfidence(next);
    saveDraft(answers, next);
  };

  const totalPoints = mock.questions.reduce((n, q) => n + q.points, 0);

  if (!mock.startedAt) {
    return (
      <Card className="space-y-4 text-center">
        <FileText className="mx-auto h-8 w-8 text-indigo-400" />
        <div className="text-lg font-semibold">Simulazione pronta</div>
        <p className="text-sm text-zinc-400">
          {mock.questions.length} domande · {totalPoints} punti · {mock.durationMin} minuti
          {mock.source === "offline" ? " · composta dagli esamini" : ""}. Quando avvii, il tempo scorre anche se chiudi la pagina.
        </p>
        <div className="flex justify-center gap-2">
          <Button onClick={onStart}>
            <Play className="h-4 w-4" /> Inizia l&apos;esame
          </Button>
          <Button variant="ghost" onClick={onDiscard}>
            Elimina
          </Button>
        </div>
      </Card>
    );
  }

  const warn = remaining <= 300;
  return (
    <div className="space-y-4">
      <div
        className={clsx(
          "sticky top-0 z-10 flex items-center justify-between rounded-xl border px-4 py-3 backdrop-blur",
          warn ? "border-red-800 bg-red-950/80" : "border-zinc-800 bg-zinc-900/90",
        )}
      >
        <span className="flex items-center gap-2 text-sm text-zinc-300">
          <AlarmClock className={clsx("h-4 w-4", warn && "animate-pulse text-red-400")} />
          Tempo rimasto
        </span>
        <span className={clsx("font-mono text-2xl font-bold tabular-nums", warn ? "text-red-300" : "text-zinc-100")}>{fmt(remaining)}</span>
        <span className="text-xs text-zinc-500">
          {Object.values(answers).filter((a) => a.trim()).length}/{mock.questions.length} risposte
        </span>
      </div>

      {mock.questions.map((q, i) => (
        <Card key={q.id} className="space-y-3">
          <div className="flex items-center gap-2 text-xs text-zinc-500">
            <span className="font-semibold text-zinc-300">Esercizio {i + 1}</span>
            <Badge>{TYPE_LABEL[q.type]}</Badge>
            <span>{q.points} punti</span>
          </div>
          <p className="whitespace-pre-wrap text-zinc-100">{q.prompt}</p>
          {q.code && <pre className="overflow-x-auto rounded-lg border border-zinc-800 bg-zinc-950 p-3 font-mono text-sm">{q.code}</pre>}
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
                  <input type="radio" name={q.id} checked={answers[q.id] === String(oi)} onChange={() => setAnswer(q.id, String(oi))} className="accent-indigo-500" />
                  {opt}
                </label>
              ))}
            </div>
          ) : (
            <textarea
              value={answers[q.id] ?? ""}
              onChange={(e) => setAnswer(q.id, e.target.value)}
              rows={q.type === "open" ? 7 : 3}
              className={clsx(input, q.type === "code-output" && "font-mono")}
              placeholder={q.type === "open" ? "Svolgi l'esercizio mostrando i passaggi" : "La tua risposta"}
            />
          )}
          <ConfidencePicker value={confidence[q.id]} onChange={(c) => setSure(q.id, c)} />
        </Card>
      ))}

      <div className="flex items-center justify-end gap-3">
        {missing > 0 && (
          <span className="mr-auto text-sm text-amber-300">
            Per consegnare indica quanto sei sicuro: {missing === 1 ? "manca 1 domanda" : `mancano ${missing} domande`}. Se scade il tempo si
            consegna comunque: le domande senza risposta valgono 0.
          </span>
        )}
        <Button
          loading={busy}
          disabled={missing > 0}
          onClick={() => {
            if (!confirm("Consegnare l'esame?")) return;
            submitted.current = true;
            if (saveTimer.current) clearTimeout(saveTimer.current);
            onDraft(answers, confidence);
            onSubmit(false, answers, confidence);
          }}
        >
          {busy ? "Correzione in corso…" : "Consegna l'esame"}
        </Button>
      </div>
    </div>
  );
}

// ---------- Risultato ----------

function MockResult({ subject, mock, onBack }: { subject: Subject; mock: MockExam; onBack: () => void }) {
  const a = mock.attempt!;
  const answers = mock.draft ?? {};
  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-center gap-6">
        <div className={clsx("text-5xl font-bold", a.passed ? "text-emerald-400" : "text-red-400")}>{gradeLabel(a.grade)}</div>
        <div className="text-sm text-zinc-400">
          <div className="text-base font-semibold text-zinc-100">{a.passed ? "Esame superato" : "Esame non superato"} ({a.score}%)</div>
          {a.results.filter((r) => r.correct).length}/{a.results.length} risposte corrette · tempo {fmt(a.timeUsedSec)} su {mock.durationMin} min
          {a.autoSubmitted && " · consegnato allo scadere"}
          <div className="mt-1">
            Le risposte sbagliate sono diventate{" "}
            <Link href={`/subject/${subject.id}/flashcards`} className="text-indigo-300 underline">
              flashcard
            </Link>
            .
          </div>
        </div>
        <SkillBreakdown questions={mock.questions} results={a.results} />
      </Card>
      {mock.questions.map((q, i) => {
        const r = a.results[i];
        const ans = answers[q.id] ?? "";
        return (
          <Card key={q.id} className={clsx("space-y-2", r.correct ? "border-emerald-900/60" : "border-red-900/60")}>
            <div className="flex items-center gap-2 text-sm">
              {r.correct ? <CheckCircle2 className="h-4 w-4 text-emerald-400" /> : <XCircle className="h-4 w-4 text-red-400" />}
              <span className="font-medium">Esercizio {i + 1}</span>
              <span className="text-xs text-zinc-500">
                {Math.round(r.score * q.points * 10) / 10}/{q.points} punti
                {a.confidence?.[q.id] && ` · ${CONFIDENCE_LABEL[a.confidence[q.id]]}`}
              </span>
              {isOverconfident(r, a.confidence) && <Badge tone="red">Pensavi di saperlo</Badge>}
            </div>
            <p className="whitespace-pre-wrap text-sm text-zinc-200">{q.prompt}</p>
            {q.code && <pre className="overflow-x-auto rounded-lg bg-zinc-950 p-2 font-mono text-xs">{q.code}</pre>}
            <div className="text-sm">
              <span className="text-zinc-500">La tua risposta: </span>
              <span className="whitespace-pre-wrap">{q.type === "multiple" ? (q.options?.[Number(ans)] ?? "—") : ans || "—"}</span>
            </div>
            {!r.correct && (
              <div className="rounded-lg bg-zinc-950 p-3 text-sm">
                <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Soluzione attesa</div>
                <p className="mt-1 whitespace-pre-wrap text-zinc-200">{q.expected}</p>
              </div>
            )}
            <p className="text-sm text-zinc-400">{r.feedback}</p>
            {!r.correct && <QuestionLessonLink subject={subject} question={q} />}
          </Card>
        );
      })}
      <div className="flex justify-end">
        <Button variant="secondary" onClick={onBack}>
          Torna alle simulazioni
        </Button>
      </div>
    </div>
  );
}
