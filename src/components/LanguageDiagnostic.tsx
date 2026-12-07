"use client";

import { useState } from "react";
import clsx from "clsx";
import { CheckCircle2, XCircle } from "lucide-react";
import { useStore } from "@/lib/store";
import { gradeQuiz } from "@/lib/ai/client";
import { masteryFromDiagnostic } from "@/lib/languages";
import { newCard } from "@/lib/srs";
import { languageLabel } from "@/lib/languages";
import { nowIso } from "@/lib/utils";
import type { LanguageTrack, QuestionResult } from "@/lib/types";
import { Button, Card, ErrorBox } from "./ui";

const input = "w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm outline-none focus:border-indigo-500";

/**
 * Test di partenza: poche domande veloci per argomento. Il punteggio di ogni
 * argomento diventa la sua padronanza iniziale; le risposte sbagliate diventano flashcard.
 */
export default function LanguageDiagnostic({ track, onDone }: { track: LanguageTrack; onDone: () => void }) {
  const settings = useStore((s) => s.settings);
  const aiOnline = useStore((s) => s.ai.online);
  const updateLanguage = useStore((s) => s.updateLanguage);
  const addFlashcards = useStore((s) => s.addFlashcards);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [grading, setGrading] = useState(false);
  const [results, setResults] = useState<QuestionResult[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const diag = track.diagnostic;
  if (!diag) return null;
  const label = languageLabel(track.language);

  async function submit() {
    if (!diag) return;
    setGrading(true);
    setError(null);
    try {
      const quiz = { questions: diag.questions, passThreshold: 0.6, generatedAt: nowIso() };
      const r = await gradeQuiz(settings, "knowledge", quiz, answers, aiOnline);
      if (r.aiError) setError(`Correzione AI non riuscita, uso la stima offline: ${r.aiError}`);
      setResults(r.results);

      // punteggio medio per argomento → padronanza iniziale
      const perTopic = new Map<string, number[]>();
      r.results.forEach((res) => {
        const t = diag.topicOf[res.questionId];
        if (t) perTopic.set(t, [...(perTopic.get(t) ?? []), res.score]);
      });
      const total = r.results.reduce((n, x) => n + x.score, 0) / Math.max(1, r.results.length);
      updateLanguage(track.id, (t) => ({
        ...t,
        topics: t.topics.map((topic) => {
          const scores = perTopic.get(topic.id);
          if (!scores) return topic;
          const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
          return { ...topic, mastery: masteryFromDiagnostic(avg), assessed: true };
        }),
        diagnostic: { ...diag, done: { date: nowIso(), score: Math.round(total * 100) } },
      }));

      // gli errori diventano flashcard
      const wrong = diag.questions.filter((q) => !r.results.find((x) => x.questionId === q.id)?.correct);
      const known = new Set((track.flashcards ?? []).map((c) => c.sourceRef));
      addFlashcards(
        track.id,
        wrong
          .filter((q) => !known.has(q.id))
          .map((q) => {
            const topic = track.topics.find((t) => t.id === diag.topicOf[q.id]);
            return newCard({
              front: q.prompt,
              back: `${q.type === "multiple" ? q.options?.[q.correctIndex ?? 0] : q.expected}\n\n${q.explanation}`,
              code: q.code,
              source: "quiz-error",
              sourceRef: q.id,
              lessonTitle: `${label} · ${topic?.title ?? "test di partenza"}`,
            });
          }),
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setGrading(false);
    }
  }

  const answered = diag.questions.filter((q) => (answers[q.id] ?? "").trim()).length;

  return (
    <div className="space-y-4">
      {error && <ErrorBox>{error}</ErrorBox>}
      {track.topics.map((topic) => {
        const qs = diag.questions.filter((q) => diag.topicOf[q.id] === topic.id);
        if (!qs.length) return null;
        return (
          <Card key={topic.id} className="space-y-4">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-zinc-500">{topic.title}</h3>
            {qs.map((q) => {
              const res = results?.find((r) => r.questionId === q.id);
              return (
                <div key={q.id} className="space-y-2">
                  <div className="text-sm text-zinc-100">{q.prompt}</div>
                  {q.code && <pre className="overflow-x-auto rounded-lg border border-zinc-800 bg-zinc-950 p-3 font-mono text-sm">{q.code}</pre>}
                  {q.type === "multiple" ? (
                    <div className="grid gap-1.5 md:grid-cols-2">
                      {q.options?.map((o, i) => (
                        <label
                          key={i}
                          className={clsx(
                            "flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm",
                            answers[q.id] === String(i) ? "border-indigo-500 bg-indigo-950/30" : "border-zinc-800 hover:border-zinc-700",
                            results && i === q.correctIndex && "border-emerald-600",
                          )}
                        >
                          <input
                            type="radio"
                            className="accent-indigo-500"
                            disabled={!!results}
                            checked={answers[q.id] === String(i)}
                            onChange={() => setAnswers((a) => ({ ...a, [q.id]: String(i) }))}
                          />
                          <span className="font-mono text-[13px]">{o}</span>
                        </label>
                      ))}
                    </div>
                  ) : (
                    <textarea
                      className={clsx(input, "font-mono")}
                      rows={q.type === "code-output" ? 3 : 2}
                      disabled={!!results}
                      placeholder={q.type === "code-output" ? "Output esatto" : "Risposta"}
                      value={answers[q.id] ?? ""}
                      onChange={(e) => setAnswers((a) => ({ ...a, [q.id]: e.target.value }))}
                    />
                  )}
                  {res && (
                    <div className={clsx("flex gap-2 rounded-lg px-3 py-2 text-sm", res.correct ? "bg-emerald-950/40 text-emerald-200" : "bg-red-950/40 text-red-200")}>
                      {res.correct ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0" />}
                      <div className="whitespace-pre-wrap">
                        {res.feedback}
                        {!res.correct && q.type !== "multiple" && <div className="mt-1 font-mono text-xs opacity-80">Atteso: {q.expected}</div>}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </Card>
        );
      })}

      <div className="sticky bottom-4 flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/95 px-4 py-3 backdrop-blur">
        <span className="text-sm text-zinc-400">
          {results
            ? "Padronanza aggiornata: gli argomenti più deboli sono in cima. Gli errori sono diventati flashcard."
            : `${answered}/${diag.questions.length} risposte · se non ricordi, lascia vuoto: serve a misurare.`}
        </span>
        {results ? (
          <Button onClick={onDone}>Vai al percorso</Button>
        ) : (
          <Button loading={grading} onClick={submit}>
            Correggi il test
          </Button>
        )}
      </div>
    </div>
  );
}
