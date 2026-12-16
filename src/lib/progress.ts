import { coreLessons, isExtra, isOptionalBlock } from "./scope";
import type { Block, StudyMode, Subject } from "./types";

/** Un esamino superato "vale" come QUIZ_WEIGHT lezioni nel calcolo dell'avanzamento. */
export const QUIZ_WEIGHT = 2;

export interface BlockProgress {
  lessonsDone: number;
  lessonsTotal: number;
  quizPassed: boolean;
  bestScore: number | null;
  percent: number;
  /** Blocco di soli approfondimenti: non conta nell'avanzamento della materia */
  optional: boolean;
}

export interface SubjectProgress {
  lessonsDone: number;
  lessonsTotal: number;
  quizzesPassed: number;
  quizzesTotal: number;
  percent: number;
}

/** In modalità Esame contano solo le lezioni del programma; un blocco di soli extra si misura per conto suo. */
export function blockProgress(block: Block, mode: StudyMode): BlockProgress {
  const optional = isOptionalBlock(mode, block);
  const lessons = optional ? block.lessons : coreLessons(mode, block);
  const lessonsTotal = lessons.length;
  const lessonsDone = lessons.filter((l) => l.status === "done").length;
  const quizPassed = block.attempts.some((a) => a.passed);
  const bestScore = block.attempts.length
    ? Math.max(...block.attempts.map((a) => a.score))
    : null;
  const units = lessonsTotal + (optional ? 0 : QUIZ_WEIGHT);
  const done = lessonsDone + (quizPassed && !optional ? QUIZ_WEIGHT : 0);
  return {
    lessonsDone,
    lessonsTotal,
    quizPassed,
    bestScore,
    percent: units === 0 ? 0 : Math.round((done / units) * 100),
    optional,
  };
}

export function subjectProgress(subject: Subject): SubjectProgress {
  let lessonsDone = 0;
  let lessonsTotal = 0;
  let quizzesPassed = 0;
  let quizzesTotal = 0;
  for (const b of subject.blocks) {
    const p = blockProgress(b, subject.mode);
    if (p.optional) continue;
    quizzesTotal++;
    lessonsDone += p.lessonsDone;
    lessonsTotal += p.lessonsTotal;
    if (p.quizPassed) quizzesPassed++;
  }
  const units = lessonsTotal + quizzesTotal * QUIZ_WEIGHT;
  const done = lessonsDone + quizzesPassed * QUIZ_WEIGHT;
  return {
    lessonsDone,
    lessonsTotal,
    quizzesPassed,
    quizzesTotal,
    percent: units === 0 ? 0 : Math.round((done / units) * 100),
  };
}

/** Prima lezione non completata (in ordine), utile per "Riprendi da qui". */
export function nextLesson(subject: Subject) {
  for (const b of subject.blocks) {
    for (const l of b.lessons) {
      if (l.status !== "done" && !isExtra(subject.mode, l)) return { block: b, lesson: l };
    }
    if (!isOptionalBlock(subject.mode, b) && !b.attempts.some((a) => a.passed)) return { block: b, lesson: null };
  }
  return null;
}
