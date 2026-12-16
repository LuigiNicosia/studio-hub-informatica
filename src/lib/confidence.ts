import type { Confidence, QuestionResult, Subject } from "./types";

export const CONFIDENCE_LABEL: Record<Confidence, string> = { 1: "Tiro a indovinare", 2: "Credo", 3: "Sicuro" };

export const MIN_SURE_ANSWERS = 5;

export function isOverconfident(result: QuestionResult, confidence?: Record<string, Confidence>): boolean {
  return !result.correct && confidence?.[result.questionId] === 3;
}

export function missingConfidence(questions: { id: string }[], confidence: Record<string, Confidence>): number {
  return questions.filter((q) => !confidence[q.id]).length;
}

export function calibration(subject: Subject): { sure: number; correct: number; percent: number } | null {
  const attempts = [
    ...subject.blocks.flatMap((b) => b.attempts),
    ...(subject.mockExams ?? []).flatMap((m) => (m.attempt ? [m.attempt] : [])),
  ];
  let sure = 0;
  let correct = 0;
  for (const a of attempts) {
    for (const r of a.results) {
      if (a.confidence?.[r.questionId] !== 3) continue;
      sure++;
      if (r.correct) correct++;
    }
  }
  return sure < MIN_SURE_ANSWERS ? null : { sure, correct, percent: Math.round((correct / sure) * 100) };
}
