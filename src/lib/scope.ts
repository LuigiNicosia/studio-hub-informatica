import type { Block, Lesson, QuizQuestion, StudyMode, Subject } from "./types";

export function isExtra(mode: StudyMode, lesson: Lesson): boolean {
  return mode === "exam" && lesson.scope === "extra";
}

export function coreLessons(mode: StudyMode, block: Block): Lesson[] {
  return block.lessons.filter((l) => !isExtra(mode, l));
}

export function isOptionalBlock(mode: StudyMode, block: Block): boolean {
  return block.lessons.length > 0 && coreLessons(mode, block).length === 0;
}

export function coreSubject(subject: Subject): Subject {
  if (subject.mode !== "exam") return subject;
  return {
    ...subject,
    blocks: subject.blocks
      .filter((b) => !isOptionalBlock(subject.mode, b))
      .map((b) => ({ ...b, lessons: coreLessons(subject.mode, b) })),
  };
}

export function coreQuestions(subject: Subject, questions: QuizQuestion[]): QuizQuestion[] {
  const extra = new Set(subject.blocks.flatMap((b) => b.lessons.filter((l) => isExtra(subject.mode, l)).map((l) => l.id)));
  return questions.filter((q) => !q.lessonId || !extra.has(q.lessonId));
}

const BEYOND_TITLE = /^#{1,4}\s*oltre il programma\s*:?\s*$/im;

export function splitBeyond(markdown: string): { markdown: string; beyond?: string } {
  const m = BEYOND_TITLE.exec(markdown);
  if (!m) return { markdown };
  const beyond = markdown.slice(m.index + m[0].length).trim();
  return { markdown: markdown.slice(0, m.index).trim() || markdown, beyond: beyond || undefined };
}
