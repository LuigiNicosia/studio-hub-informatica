import type { Confidence, QuestionResult, Subject } from "./types";

// Sicurezza dichiarata prima di vedere la correzione: serve a scoprire gli errori
// più pericolosi, cioè le cose che credi di sapere e invece no.

export const CONFIDENCE_LABEL: Record<Confidence, string> = { 1: "Tiro a indovinare", 2: "Credo", 3: "Sicuro" };

/** Sotto questo numero di risposte "sicure" la percentuale non è significativa. */
export const MIN_SURE_ANSWERS = 5;

/** Errore su una risposta data con sicurezza massima. */
export function isOverconfident(result: QuestionResult, confidence?: Record<string, Confidence>): boolean {
  return !result.correct && confidence?.[result.questionId] === 3;
}

/** Domande per cui manca ancora la sicurezza. */
export function missingConfidence(questions: { id: string }[], confidence: Record<string, Confidence>): number {
  return questions.filter((q) => !confidence[q.id]).length;
}

/**
 * Calibrazione: tra le risposte date con sicurezza 3 (esamini + simulazioni),
 * quante erano giuste. null se ce ne sono meno di MIN_SURE_ANSWERS.
 */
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
