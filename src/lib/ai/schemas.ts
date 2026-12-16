import { z } from "zod";

// Schemi tolleranti: valori mancanti o "strani" vengono normalizzati invece
// di far fallire l'intera generazione.

const priority = z.enum(["high", "medium", "low"]).catch("medium");
const str = z.string().catch("");

export const PlanSchema = z.object({
  analysis: z
    .object({
      summary: str,
      priorities: z
        .array(z.object({ topic: z.string(), weight: priority, reason: str }))
        .catch([]),
    })
    .nullish(),
  blocks: z
    .array(
      z.object({
        title: z.string().min(1),
        description: str,
        lessons: z
          .array(
            z.object({
              title: z.string().min(1),
              summary: str,
              kind: z.enum(["theory", "coding"]).catch("theory"),
              priority,
              scope: z.enum(["core", "extra"]).catch("core"),
            }),
          )
          .min(1),
      }),
    )
    .min(1),
});
export type PlanResult = z.infer<typeof PlanSchema>;

export const DiagramSchema = z.object({
  title: str,
  mermaid: z.string().min(5),
  caption: str,
});
export type DiagramResult = z.infer<typeof DiagramSchema>;

export const LessonSchema = z.object({
  markdown: z.string().min(1),
  keyPoints: z.array(z.string()).catch([]),
  diagrams: z.array(DiagramSchema).catch([]),
  beyond: z.string().nullish().catch(null),
  exercise: z
    .object({
      prompt: z.string().min(1),
      language: z.string().catch("python"),
      starterCode: str,
      examples: str,
      referenceSolution: z.string().nullish(),
    })
    .nullish()
    .catch(null),
});
export type LessonResult = z.infer<typeof LessonSchema>;

export const ReviewSchema = z.object({
  verdict: z.enum(["correct", "partial", "wrong"]).catch("partial"),
  summary: z.string().catch("Nessun riepilogo."),
  issues: z
    .array(
      z.object({
        startLine: z.coerce.number().int().min(1).catch(1),
        endLine: z.coerce.number().int().min(1).nullish(),
        severity: z.enum(["error", "warning", "info"]).catch("error"),
        title: str,
        message: z.string(),
        hint: str,
      }),
    )
    .catch([]),
  solution: z.string().nullish(),
});
export type ReviewResult = z.infer<typeof ReviewSchema>;

export const HintSchema = z.object({ hint: z.string().min(1) });

export const QuizSchema = z.object({
  questions: z
    .array(
      z.object({
        type: z.enum(["multiple", "short", "open", "code-output"]).catch("short"),
        prompt: z.string().min(1),
        code: z.string().nullish(),
        options: z.array(z.string()).nullish(),
        correctIndex: z.coerce.number().int().nullish(),
        expected: str,
        explanation: str,
        points: z.coerce.number().min(1).max(5).catch(1),
        skill: z.enum(["recall", "reasoning", "transfer"]).nullish().catch(null),
        lessonId: z.string().nullish().catch(null),
      }),
    )
    .min(1),
});
export type QuizResult = z.infer<typeof QuizSchema>;

export const GradeSchema = z.object({
  results: z.array(
    z.object({
      id: z.coerce.string(),
      score: z.coerce.number().min(0).max(1).catch(0),
      feedback: str,
    }),
  ),
});
export type GradeResult = z.infer<typeof GradeSchema>;

export const FlashcardsSchema = z.object({
  cards: z
    .array(
      z.object({
        front: z.string(),
        back: z.string(),
        code: z.string().nullish(),
      }),
    )
    .min(1),
});

export const LanguageSetupSchema = z.object({
  topics: z
    .array(
      z.object({
        title: z.string().min(1),
        questions: QuizSchema.shape.questions.catch([]),
      }),
    )
    .min(3),
});

export const SheetSchema = z.object({ markdown: z.string().min(20) });

export const DrillsSchema = z.object({
  drills: z
    .array(
      z.object({
        topic: z.coerce.string().catch(""),
        kind: z.enum(["write", "predict", "fix"]).catch("write"),
        prompt: z.string().min(1),
        code: z.string().nullish(),
        expected: z.string().min(1),
        explanation: z.string().catch(""),
        targetSec: z.coerce.number().min(20).max(1800).catch(180),
      }),
    )
    .min(1),
});

export const RecallSchema = z.object({
  score: z.coerce.number().min(0).max(100).catch(50),
  summary: str,
  concepts: z
    .array(
      z.object({
        concept: z.string().min(1),
        status: z.enum(["ok", "partial", "missing", "wrong"]).catch("partial"),
        comment: str,
      }),
    )
    .catch([]),
  misconceptions: z.array(z.object({ quote: str, correction: z.string().min(1) })).catch([]),
  strengths: z.array(z.string()).catch([]),
  followUp: z.object({ question: z.string().min(1), expected: z.string().min(1) }).nullish().catch(null),
});
