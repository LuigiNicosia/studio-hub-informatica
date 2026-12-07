"use client";

import type { z } from "zod";
import { selectRelevantContext, keywordSimilarity } from "../retrieval";
import type {
  AISettings,
  Block,
  CodeReview,
  Diagram,
  Lesson,
  LessonContent,
  QuestionResult,
  Quiz,
  QuizQuestion,
  StudyMode,
  Subject,
  Material,
} from "../types";
import { nowIso, uid } from "../utils";
import { extractJson } from "./json";
import {
  diagramRepairPrompt,
  diagramVariantPrompt,
  gradePrompt,
  JSON_RULES,
  lessonPrompt,
  planPrompt,
  quizPrompt,
  reviewPrompt,
  tutorSystem,
} from "./prompts";
import {
  DiagramSchema,
  GradeSchema,
  LessonSchema,
  PlanSchema,
  QuizSchema,
  ReviewSchema,
  type PlanResult,
} from "./schemas";

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export class AIRequestError extends Error {
  constructor(
    message: string,
    public code: string,
  ) {
    super(message);
  }
  /** true se il motore AI non è raggiungibile/attivo (=> modalità offline) */
  get isUnavailable() {
    return ["offline", "disabled", "config"].includes(this.code);
  }
}

export async function callAI(settings: AISettings, messages: ChatMessage[]): Promise<string> {
  let res: Response;
  try {
    res = await fetch("/api/ai", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ settings, messages }),
    });
  } catch (err) {
    throw new AIRequestError(`Server dell'app non raggiungibile: ${(err as Error).message}`, "offline");
  }
  const data = (await res.json().catch(() => ({}))) as { text?: string; error?: string; code?: string };
  if (!res.ok) throw new AIRequestError(data.error ?? `Errore HTTP ${res.status}`, data.code ?? "upstream");
  if (!data.text) throw new AIRequestError("Il modello ha restituito una risposta vuota.", "upstream");
  return data.text;
}

/**
 * Chiede al modello un JSON e lo valida con uno schema zod.
 * Se la risposta non è valida, fa un tentativo di "riparazione" chiedendo al modello di correggerla.
 */
async function callJson<S extends z.ZodType>(
  settings: AISettings,
  system: string,
  user: string,
  schema: S,
): Promise<z.infer<S>> {
  const raw = await callAI(settings, [
    { role: "system", content: system },
    { role: "user", content: user },
  ]);
  try {
    return schema.parse(extractJson(raw));
  } catch (firstErr) {
    const repaired = await callAI(settings, [
      {
        role: "system",
        content: `Sei un validatore JSON. Correggi l'input in modo che sia JSON valido e rispetti lo schema descritto nella richiesta originale.\n${JSON_RULES}`,
      },
      {
        role: "user",
        content: `Richiesta originale (estratto):\n${user.slice(-2500)}\n\nRisposta da correggere:\n${raw}\n\nErrore: ${(firstErr as Error).message.slice(0, 600)}`,
      },
    ]);
    try {
      return schema.parse(extractJson(repaired));
    } catch (err) {
      throw new AIRequestError(
        `Il modello non ha prodotto una risposta strutturata valida. Riprova o usa un modello più capace. (${(err as Error).message.slice(0, 200)})`,
        "format",
      );
    }
  }
}

export function cleanMermaid(code: string): string {
  return code
    .replace(/^```(?:mermaid)?\s*/i, "")
    .replace(/```\s*$/, "")
    .replace(/\\n/g, "\n")
    .trim();
}

function toDiagram(d: { title: string; mermaid: string; caption: string }, variant: Diagram["variant"]): Diagram {
  return { id: uid("dg"), title: d.title || "Diagramma", mermaid: cleanMermaid(d.mermaid), caption: d.caption, variant, createdAt: nowIso() };
}

// ---------- Piano di studio ----------

export async function generatePlan(
  settings: AISettings,
  input: { name: string; description: string; mode: StudyMode; examDate?: string; materials: Material[] },
): Promise<PlanResult> {
  const context = selectRelevantContext(input.materials, "", settings.maxContextChars);
  return callJson(settings, tutorSystem(input.mode), planPrompt({ ...input, context }), PlanSchema);
}

// ---------- Lezione ----------

export async function generateLesson(
  settings: AISettings,
  subject: Subject,
  block: Block,
  lesson: Lesson,
): Promise<LessonContent> {
  const context = selectRelevantContext(
    subject.materials,
    `${lesson.title} ${lesson.summary} ${block.title}`,
    Math.floor(settings.maxContextChars * 0.7),
  );
  const r = await callJson(settings, tutorSystem(subject.mode), lessonPrompt(subject, block, lesson, context), LessonSchema);
  return {
    markdown: r.markdown,
    keyPoints: r.keyPoints,
    diagrams: r.diagrams.map((d) => toDiagram(d, "standard")),
    exercise:
      lesson.kind === "coding" && r.exercise
        ? {
            prompt: r.exercise.prompt,
            language: r.exercise.language.toLowerCase(),
            starterCode: r.exercise.starterCode,
            examples: r.exercise.examples,
            referenceSolution: r.exercise.referenceSolution ?? undefined,
          }
        : undefined,
    generatedAt: nowIso(),
  };
}

// ---------- Diagrammi ----------

export async function generateDiagramVariant(
  settings: AISettings,
  mode: StudyMode,
  lesson: Lesson,
  base: Diagram | null,
  variant: "simplified" | "alternative" | "custom",
  request = "",
): Promise<Diagram> {
  const r = await callJson(
    settings,
    tutorSystem(mode),
    diagramVariantPrompt(lesson, base?.mermaid ?? null, variant, request),
    DiagramSchema,
  );
  return toDiagram(r, variant);
}

export async function repairDiagram(settings: AISettings, diagram: Diagram, error: string): Promise<string> {
  const r = await callJson(settings, tutorSystem("knowledge"), diagramRepairPrompt(diagram.mermaid, error), DiagramSchema);
  return cleanMermaid(r.mermaid);
}

// ---------- Correzione codice ----------

export async function reviewCode(
  settings: AISettings,
  mode: StudyMode,
  lesson: Lesson,
  language: string,
  code: string,
  wantSolution: boolean,
): Promise<CodeReview> {
  const ex = lesson.content?.exercise;
  const r = await callJson(
    settings,
    tutorSystem(mode),
    reviewPrompt({
      lesson,
      exercisePrompt: ex?.prompt ?? lesson.summary,
      examples: ex?.examples ?? "",
      language,
      code,
      wantSolution,
    }),
    ReviewSchema,
  );
  const lineCount = code.split("\n").length;
  return {
    verdict: r.verdict,
    summary: r.summary,
    issues: r.issues.map((i) => {
      const start = Math.min(Math.max(1, i.startLine), lineCount);
      const end = Math.min(Math.max(start, i.endLine ?? start), lineCount);
      return { startLine: start, endLine: end, severity: i.severity, title: i.title || "Problema", message: i.message, hint: i.hint };
    }),
    solution: wantSolution ? (r.solution ?? undefined) : undefined,
    reviewedCode: code,
    createdAt: nowIso(),
  };
}

// ---------- Esamino ----------

export async function generateQuiz(settings: AISettings, subject: Subject, block: Block): Promise<Quiz> {
  const context = selectRelevantContext(
    subject.materials,
    `${block.title} ${block.lessons.map((l) => l.title).join(" ")}`,
    Math.floor(settings.maxContextChars * 0.6),
  );
  const r = await callJson(settings, tutorSystem(subject.mode), quizPrompt(subject, block, context), QuizSchema);
  const questions: QuizQuestion[] = r.questions
    .map((q) => {
      const base = {
        id: uid("q"),
        prompt: q.prompt,
        code: q.code ?? undefined,
        expected: q.expected,
        explanation: q.explanation,
        points: Math.round(q.points),
      };
      if (q.type === "multiple") {
        const options = (q.options ?? []).filter(Boolean);
        const idx = q.correctIndex ?? -1;
        if (options.length < 2 || idx < 0 || idx >= options.length) {
          // scelta multipla malformata: la trasformiamo in domanda breve
          return { ...base, type: "short" as const };
        }
        return { ...base, type: "multiple" as const, options, correctIndex: idx, expected: q.expected || options[idx] };
      }
      return { ...base, type: q.type };
    })
    .filter((q) => q.prompt.trim().length > 0);
  return { questions, passThreshold: 0.6, generatedAt: nowIso() };
}

function normalizeOutput(s: string): string {
  return s.trim().replace(/\r/g, "").replace(/[ \t]+/g, " ").replace(/\s*\n\s*/g, "\n").toLowerCase();
}

/**
 * Corregge un esamino. Scelta multipla e output di codice vengono corretti in modo
 * deterministico; le risposte aperte/brevi dall'AI se disponibile, altrimenti con
 * un'euristica offline chiaramente segnalata.
 */
export async function gradeQuiz(
  settings: AISettings,
  mode: StudyMode,
  quiz: Quiz,
  answers: Record<string, string>,
  aiOnline: boolean,
): Promise<{ results: QuestionResult[]; aiUsed: boolean; aiError?: string }> {
  const results = new Map<string, QuestionResult>();
  const needsAI: QuizQuestion[] = [];

  for (const q of quiz.questions) {
    const ans = answers[q.id] ?? "";
    if (q.type === "multiple") {
      const correct = Number(ans) === q.correctIndex;
      results.set(q.id, {
        questionId: q.id,
        score: correct ? 1 : 0,
        correct,
        feedback: correct ? "Corretto." : `Risposta corretta: "${q.options?.[q.correctIndex ?? 0]}". ${q.explanation}`,
        gradedBy: "auto",
      });
    } else if (q.type === "code-output" && normalizeOutput(ans) === normalizeOutput(q.expected) && ans.trim()) {
      results.set(q.id, { questionId: q.id, score: 1, correct: true, feedback: "Output esatto.", gradedBy: "auto" });
    } else if (!ans.trim()) {
      results.set(q.id, {
        questionId: q.id,
        score: 0,
        correct: false,
        feedback: `Nessuna risposta. Riferimento: ${q.expected}`,
        gradedBy: "auto",
      });
    } else {
      needsAI.push(q);
    }
  }

  let aiUsed = false;
  let aiError: string | undefined;
  if (needsAI.length && aiOnline) {
    try {
      const r = await callJson(
        settings,
        tutorSystem(mode),
        gradePrompt(
          needsAI.map((q) => ({ id: q.id, type: q.type, prompt: q.prompt, code: q.code, expected: q.expected, answer: answers[q.id] ?? "" })),
          mode,
        ),
        GradeSchema,
      );
      for (const g of r.results) {
        const q = needsAI.find((x) => x.id === g.id);
        if (!q) continue;
        results.set(q.id, {
          questionId: q.id,
          score: g.score,
          correct: g.score >= 0.6,
          feedback: g.feedback || q.explanation,
          gradedBy: "ai",
        });
      }
      aiUsed = true;
    } catch (err) {
      aiError = (err as Error).message;
    }
  }

  // Fallback offline per ciò che l'AI non ha corretto
  for (const q of needsAI) {
    if (results.has(q.id)) continue;
    const sim = keywordSimilarity(answers[q.id] ?? "", q.expected);
    const score = Math.min(1, Math.round(sim * 1.25 * 100) / 100);
    results.set(q.id, {
      questionId: q.id,
      score,
      correct: score >= 0.6,
      feedback: `Valutazione approssimata offline (copertura dei concetti chiave: ${Math.round(sim * 100)}%). Confronta con il riferimento: ${q.expected}`,
      gradedBy: "offline-heuristic",
    });
  }

  return { results: quiz.questions.map((q) => results.get(q.id)!), aiUsed, aiError };
}
