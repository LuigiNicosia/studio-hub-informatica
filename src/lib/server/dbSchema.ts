import { z } from "zod";

// Controllo della struttura di ciò che arriva a /api/db. Si verificano i campi su
// cui l'app fa affidamento; quelli in più passano (i campi nuovi sono facoltativi),
// e si salva sempre l'oggetto originale, quindi nessun dato viene perso.

export const MAX_DB_BYTES = 50 * 1024 * 1024;

const id = z.string().min(1).max(200);
const text = z.string();
const minutes = z.record(z.string(), z.number()).optional();

const flashcard = z.looseObject({
  id,
  front: text,
  back: text,
  ease: z.number(),
  interval: z.number(),
  reps: z.number(),
  lapses: z.number(),
  due: text,
});

const question = z.looseObject({ id, type: text, prompt: text, options: z.array(text).optional() });

const content = z.looseObject({
  markdown: text,
  keyPoints: z.array(text),
  diagrams: z.array(z.looseObject({ id, title: text, mermaid: text })),
  beyond: text.optional(),
});

const lesson = z.looseObject({
  id,
  title: text,
  kind: z.enum(["theory", "coding"]),
  status: z.enum(["todo", "in-progress", "done"]),
  content: content.optional(),
  code: z.looseObject({ language: text, code: text, reviews: z.array(z.looseObject({})) }).optional(),
  recalls: z.array(z.looseObject({ id })).optional(),
});

const block = z.looseObject({
  id,
  title: text,
  lessons: z.array(lesson),
  quiz: z.looseObject({ questions: z.array(question), passThreshold: z.number() }).optional(),
  attempts: z.array(z.looseObject({ id, score: z.number() })),
});

const subject = z.looseObject({
  id,
  name: text,
  mode: z.enum(["exam", "knowledge"]),
  examDate: text.optional(),
  materials: z.array(z.looseObject({ id, name: text, text })),
  blocks: z.array(block),
  flashcards: z.array(flashcard).optional(),
  mockExams: z.array(z.looseObject({ id, questions: z.array(question) })).optional(),
  studyMinutes: minutes,
});

const language = z.looseObject({
  id,
  language: text,
  topics: z.array(z.looseObject({ id, title: text, mastery: z.number() })),
  drills: z.array(z.looseObject({ id, topicId: text, prompt: text })),
  attempts: z.array(z.looseObject({ drillId: text, score: z.number() })),
  flashcards: z.array(flashcard).optional(),
  studyMinutes: minutes,
});

const prefs = z.looseObject({
  pomodoroWorkMin: z.number().min(1).max(600).optional(),
  pomodoroShortBreakMin: z.number().min(1).max(600).optional(),
  pomodoroLongBreakMin: z.number().min(1).max(600).optional(),
  pomodoroLongEvery: z.number().min(1).max(100).optional(),
  allowSkipBreak: z.boolean().optional(),
  restWeekdays: z.array(z.number().int().min(0).max(6)).max(7).optional(),
  maxDailyMinutes: z.number().min(1).max(1440).optional(),
  sound: z.boolean().optional(),
});

const database = z.looseObject({
  subjects: z.array(subject).max(1000),
  settings: z.looseObject({}).optional(),
  prefs: prefs.optional(),
  languages: z.array(language).max(200).optional(),
});

/** Messaggio d'errore leggibile, oppure null se la struttura è valida. */
export function databaseError(value: unknown): string | null {
  const r = database.safeParse(value);
  if (r.success) return null;
  const issue = r.error.issues[0];
  return `Struttura database non valida (${issue.path.join(".") || "radice"}: ${issue.message})`.slice(0, 300);
}
