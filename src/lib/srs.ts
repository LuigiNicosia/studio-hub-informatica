import { addDays, diffDays, todayStr } from "./dates";
import { tokenize } from "./retrieval";
import type { Confidence, Flashcard, Lesson, QuizQuestion, Subject } from "./types";
import { nowIso, uid } from "./utils";

// Ripasso a intervalli con una variante dell'algoritmo SM-2 (quello di Anki/SuperMemo).
// Ogni risposta sposta la scadenza della scheda: più la ricordi facilmente,
// più a lungo aspetterai prima di rivederla.

export type Grade = 0 | 1 | 2 | 3; // 0 = di nuovo, 1 = difficile, 2 = bene, 3 = facile

export const GRADE_LABEL: Record<Grade, string> = { 0: "Di nuovo", 1: "Difficile", 2: "Bene", 3: "Facile" };

const MIN_EASE = 1.3;
/** Errori commessi da "sicuro": la scheda parte più difficile e torna più spesso. */
const OVERCONFIDENT_EASE = 2.0;

export function newCard(
  data: Pick<Flashcard, "front" | "back" | "source"> & Partial<Pick<Flashcard, "code" | "sourceRef" | "lessonTitle" | "ease">>,
  today = todayStr(),
): Flashcard {
  return { id: uid("fc"), createdAt: nowIso(), ease: 2.5, interval: 0, reps: 0, lapses: 0, due: today, ...data };
}

/** Nuovo intervallo (giorni) per un voto, senza modificare la scheda. */
export function nextInterval(card: Flashcard, grade: Grade): number {
  if (grade === 0) return 1;
  if (card.reps === 0) return grade === 3 ? 3 : 1;
  if (card.reps === 1) return grade === 1 ? 3 : grade === 2 ? 6 : 8;
  const base = Math.max(1, card.interval);
  if (grade === 1) return Math.max(base + 1, Math.round(base * 1.2));
  if (grade === 2) return Math.max(base + 1, Math.round(base * card.ease));
  return Math.max(base + 2, Math.round(base * card.ease * 1.3));
}

/**
 * Applica un voto. Se c'è una data d'esame, la scheda viene comunque
 * riproposta prima dell'esame (al più tardi il giorno precedente).
 */
export function reviewCard(card: Flashcard, grade: Grade, opts: { today?: string; examDate?: string } = {}): Flashcard {
  const today = opts.today ?? todayStr();
  let interval = nextInterval(card, grade);
  if (opts.examDate) {
    const untilEve = diffDays(today, opts.examDate) - 1;
    if (untilEve >= 1 && interval > untilEve) interval = untilEve;
  }
  const easeDelta = grade === 0 ? -0.2 : grade === 1 ? -0.15 : grade === 3 ? 0.15 : 0;
  return {
    ...card,
    ease: Math.max(MIN_EASE, Math.round((card.ease + easeDelta) * 100) / 100),
    interval,
    reps: grade === 0 ? 0 : card.reps + 1,
    lapses: grade === 0 ? card.lapses + 1 : card.lapses,
    due: addDays(today, interval),
    lastReviewed: nowIso(),
  };
}

export function dueCards(cards: Flashcard[] | undefined, today = todayStr()): Flashcard[] {
  return (cards ?? []).filter((c) => c.due <= today).sort((a, b) => a.due.localeCompare(b.due));
}

export function formatInterval(days: number): string {
  if (days <= 1) return "domani";
  if (days < 30) return `${days} giorni`;
  const months = Math.round(days / 30);
  return months === 1 ? "1 mese" : `${months} mesi`;
}

// ---------- Generazione senza AI ----------

/** Schede dalle risposte sbagliate di un esamino o di una simulazione. */
export function cardsFromErrors(
  subject: Subject,
  questions: QuizQuestion[],
  results: { questionId: string; correct: boolean }[],
  confidence?: Record<string, Confidence>,
): Flashcard[] {
  const existing = new Set((subject.flashcards ?? []).flatMap((c) => [c.sourceRef, c.front.trim()]));
  const cards: Flashcard[] = [];
  for (const r of results) {
    if (r.correct || existing.has(r.questionId)) continue;
    const q = questions.find((x) => x.id === r.questionId);
    if (!q || existing.has(q.prompt.trim())) continue;
    existing.add(q.prompt.trim());
    const lesson = q.lessonId ? subject.blocks.flatMap((b) => b.lessons).find((l) => l.id === q.lessonId) : undefined;
    const answer =
      q.type === "multiple" && q.options && q.correctIndex !== undefined ? q.options[q.correctIndex] : q.expected;
    cards.push(
      newCard({
        front: q.prompt,
        code: q.code,
        back: [answer, q.explanation].filter(Boolean).join("\n\n"),
        source: "quiz-error",
        sourceRef: lesson?.id ?? q.id,
        ...(lesson ? { lessonTitle: lesson.title } : {}),
        ...(confidence?.[q.id] === 3 ? { ease: OVERCONFIDENT_EASE } : {}),
      }),
    );
  }
  return cards;
}

/**
 * Schede "a completamento" dai punti chiave di una lezione (funziona offline):
 * la parola più significativa di ogni punto viene nascosta.
 */
export function clozeCardsFromLesson(lesson: Lesson): Flashcard[] {
  const points = lesson.content?.keyPoints ?? [];
  const cards: Flashcard[] = [];
  for (const point of points) {
    // parole "vere" del testo originale (accenti compresi), escluse le parole vuote
    const words = (point.match(/[\p{L}\p{N}_]{5,}/gu) ?? []).filter((w) => tokenize(w).length > 0);
    if (!words.length) continue;
    const target = [...words].sort((a, b) => b.length - a.length)[0];
    const at = point.indexOf(target);
    cards.push(
      newCard({
        front: `Completa: ${point.slice(0, at)}_____${point.slice(at + target.length)}`,
        back: `${target}\n\n${point}`,
        source: "lesson",
        sourceRef: lesson.id,
        lessonTitle: lesson.title,
      }),
    );
  }
  return cards;
}
