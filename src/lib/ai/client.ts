"use client";

import type { z } from "zod";
import { selectRelevantContext, keywordSimilarity, splitSlides } from "../retrieval";
import type {
  AISettings,
  Block,
  CodeReview,
  CodingExercise,
  Flashcard,
  MockExam,
  Diagram,
  Lesson,
  LessonContent,
  QuestionResult,
  Quiz,
  QuizQuestion,
  StudyMode,
  Subject,
  Material,
  Drill,
  LangTopic,
  LanguageTrack,
  RecallResult,
} from "../types";
import { MATERIAL_KIND_LABEL } from "../types";
import { nowIso, truncate, uid } from "../utils";
import { newCard } from "../srs";
import { coreLessons, coreQuestions, coreSubject, splitBeyond } from "../scope";
import { extractJson } from "./json";
import {
  diagramRepairPrompt,
  flashcardsPrompt,
  mockExamPrompt,
  DIGEST_SYSTEM,
  digestPrompt,
  diagramVariantPrompt,
  gradePrompt,
  hintPrompt,
  JSON_RULES,
  lessonPrompt,
  planPrompt,
  quizPrompt,
  reviewPrompt,
  tutorSystem,
  languageSystem,
  languageSetupPrompt,
  cheatSheetPrompt,
  drillsPrompt,
  languageCardsPrompt,
  recallPrompt,
} from "./prompts";
import {
  DiagramSchema,
  FlashcardsSchema,
  GradeSchema,
  HintSchema,
  LessonSchema,
  PlanSchema,
  QuizSchema,
  ReviewSchema,
  LanguageSetupSchema,
  SheetSchema,
  DrillsSchema,
  RecallSchema,
  type PlanResult,
  type QuizResult,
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

// ---------- Lettura slide per slide (map) ----------

/** Raggruppa le slide (o pezzi di testo) in lotti che stanno nel budget di una richiesta. */
function batchForDigest(text: string, batchChars: number): { batches: string[]; hasSlides: boolean } {
  const slides = splitSlides(text);
  const units = slides.length ? slides : text.split(/\n{2,}/);
  const batches: string[] = [];
  let current = "";
  for (const u of units) {
    const piece = u.length > batchChars ? u.slice(0, batchChars) : u;
    if (current && current.length + piece.length + 2 > batchChars) {
      batches.push(current);
      current = piece;
    } else {
      current = current ? `${current}\n\n${piece}` : piece;
    }
  }
  if (current) batches.push(current);
  return { batches, hasSlides: slides.length > 0 };
}

/**
 * Fa leggere all'AI un materiale intero, a lotti di slide, e ne ottiene una
 * sintesi "Slide N: ..." per ogni slide. Serve quando il materiale non entra
 * tutto in un singolo prompt: così nessuna slide viene scartata.
 */
export async function digestMaterial(
  settings: AISettings,
  material: Material,
  onProgress?: (message: string) => void,
): Promise<string> {
  const batchChars = Math.min(60_000, Math.max(4_000, Math.floor(settings.maxContextChars * 0.8)));
  const { batches, hasSlides } = batchForDigest(material.text, batchChars);
  const out: string[] = [];
  for (let i = 0; i < batches.length; i++) {
    const first = batches[i].match(/\[Slide (\d+)/)?.[1];
    const last = [...batches[i].matchAll(/\[Slide (\d+)/g)].pop()?.[1];
    onProgress?.(
      `Leggo "${material.name}"${first ? `: slide ${first}–${last}${material.pages ? ` di ${material.pages}` : ""}` : `: parte ${i + 1} di ${batches.length}`}…`,
    );
    const text = await callAI(settings, [
      { role: "system", content: DIGEST_SYSTEM },
      {
        role: "user",
        content: digestPrompt({
          materialName: material.name,
          kindLabel: MATERIAL_KIND_LABEL[material.kind],
          part: i + 1,
          parts: batches.length,
          text: batches[i],
          hasSlides,
        }),
      },
    ]);
    out.push(text.trim());
  }
  return out.join("\n");
}

// ---------- Piano di studio ----------

/**
 * Prepara il contesto per il piano. Se tutti i materiali stanno nel budget li
 * passa interi; altrimenti fa leggere all'AI ogni materiale lungo slide per
 * slide (map) e costruisce il piano sulle sintesi (reduce).
 * Restituisce anche le sintesi nuove, da salvare sul materiale.
 */
async function buildPlanContext(
  settings: AISettings,
  materials: Material[],
  onProgress?: (message: string) => void,
): Promise<{ context: string; digests: Record<string, string> }> {
  const budget = settings.maxContextChars;
  const total = materials.reduce((n, m) => n + m.text.length, 0);
  if (total <= budget) {
    return { context: selectRelevantContext(materials, "", budget), digests: {} };
  }
  const digests: Record<string, string> = {};
  const sections: string[] = [];
  for (const m of materials) {
    let body = m.text;
    if (m.text.length > 3_000) {
      const digest = m.digest ?? (await digestMaterial(settings, m, onProgress));
      if (!m.digest) digests[m.id] = digest;
      body = digest;
    }
    sections.push(`--- [${m.name} · ${MATERIAL_KIND_LABEL[m.kind]}${m.text.length > 3_000 ? " · sintesi slide per slide" : ""}] ---\n${body}`);
  }
  // Se anche le sintesi superano il budget, ogni materiale viene ridotto in proporzione
  let context = sections.join("\n\n");
  if (context.length > budget) {
    const share = Math.floor(budget / sections.length);
    context = sections.map((s) => truncate(s, share)).join("\n\n");
  }
  return { context, digests };
}

export async function generatePlan(
  settings: AISettings,
  input: { name: string; description: string; mode: StudyMode; examDate?: string; materials: Material[] },
  onProgress?: (message: string) => void,
): Promise<{ plan: PlanResult; digests: Record<string, string> }> {
  const { context, digests } = await buildPlanContext(settings, input.materials, onProgress);
  onProgress?.("Costruisco il piano di studio…");
  const plan = await callJson(settings, tutorSystem(input.mode), planPrompt({ ...input, context }), PlanSchema);
  return { plan, digests };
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
  const body = subject.mode === "exam" ? splitBeyond(r.markdown) : { markdown: r.markdown };
  return {
    markdown: body.markdown,
    beyond: subject.mode === "exam" ? r.beyond?.trim() || body.beyond : undefined,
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

// ---------- Indizi a livelli ----------

export type HintLevel = 1 | 2 | 3;

const MAX_HINT_CHARS = 400;

const GENERIC_HINT: Record<HintLevel, string> = {
  1: "Prova a eseguire a mano il tuo codice sul primo esempio: in quale punto il risultato smette di essere quello che ti aspetti?",
  2: "Guarda la parte ancora incompleta: quali variabili devono cambiare a ogni passo, e quale condizione deve fermare il procedimento? Controlla anche il caso più piccolo possibile.",
  3: "Procedi così:\n1. gestisci il caso vuoto o più semplice;\n2. prepara le variabili di partenza;\n3. ripeti il passo principale finché serve, aggiornandole;\n4. restituisci il risultato, anche quando non trovi nulla.",
};

/** Un indizio è accettabile se non svela codice (e, ai livelli 1-2, se è breve). */
export function isHintAcceptable(hint: string, level: HintLevel, referenceSolution = ""): boolean {
  if (level < 3) return !/```|~~~/.test(hint) && hint.length <= MAX_HINT_CHARS;
  // Livello 3: lo pseudocodice va bene, ma non deve ricopiare la soluzione
  const norm = (s: string) => s.replace(/#.*$|\/\/.*$/, "").replace(/\s+/g, "");
  const solution = new Set(referenceSolution.split("\n").map(norm).filter((l) => l.length >= 6));
  const copied = hint.split("\n").filter((l) => solution.has(norm(l))).length;
  return copied < 3 && !/```(?!\s*(?:text|txt|pseudo\w*|plaintext)?\s*\n)/i.test(hint.replace(/\n```\s*(?=\n|$)/g, "\n"));
}

/**
 * Indizio per chi è bloccato: 1 = domanda, 2 = concetto o riga, 3 = pseudocodice.
 * Se il modello svela troppo si riprova una volta, poi si usa un indizio generico.
 */
export async function getHint(
  settings: AISettings,
  exercise: CodingExercise,
  code: string,
  level: HintLevel,
  previousHints: string[],
): Promise<string> {
  const ask = async (stricter: boolean) => {
    const r = await callJson(settings, tutorSystem("knowledge"), hintPrompt({ exercise, code, level, previousHints, stricter }), HintSchema);
    return r.hint.trim();
  };
  const first = await ask(false);
  if (isHintAcceptable(first, level, exercise.referenceSolution)) return first;
  try {
    const second = await ask(true);
    if (isHintAcceptable(second, level, exercise.referenceSolution)) return second;
  } catch {
    /* si ripiega sull'indizio generico */
  }
  return GENERIC_HINT[level];
}

// ---------- Esamino ----------

export async function generateQuiz(settings: AISettings, subject: Subject, fullBlock: Block): Promise<Quiz> {
  // In modalità Esame le lezioni extra restano fuori dall'esamino
  const block: Block = { ...fullBlock, lessons: coreLessons(subject.mode, fullBlock) };
  const context = selectRelevantContext(
    subject.materials,
    `${block.title} ${block.lessons.map((l) => l.title).join(" ")}`,
    Math.floor(settings.maxContextChars * 0.6),
  );
  // Rigenerando, le domande attuali vengono passate al modello perché ne crei di nuove
  const previous = (block.quiz?.questions ?? []).map((q) => q.prompt.replace(/\s+/g, " ").slice(0, 240));
  const r = await callJson(settings, tutorSystem(subject.mode), quizPrompt(subject, block, context, previous), QuizSchema);
  return { questions: toQuizQuestions(r.questions, block.lessons), passThreshold: 0.6, generatedAt: nowIso() };
}

/**
 * Converte le domande validate in QuizQuestion (scelte multiple malformate → risposta breve).
 * I lessonId che non corrispondono a una lezione reale vengono scartati.
 */
function toQuizQuestions(raw: QuizResult["questions"], lessons: Lesson[] = []): QuizQuestion[] {
  const ids = new Set(lessons.map((l) => l.id));
  // i modelli piccoli a volte ricopiano anche "[id: …]"
  const lessonRef = (v?: string | null) => {
    const id = (v ?? "").replace(/^\[?\s*(?:id:)?\s*/i, "").replace(/\s*\]?\s*$/, "");
    return ids.has(id) ? id : undefined;
  };
  return raw
    .map((q) => {
      const base = {
        id: uid("q"),
        prompt: q.prompt,
        code: q.code ?? undefined,
        expected: q.expected,
        explanation: q.explanation,
        points: Math.round(q.points),
        skill: q.skill ?? undefined,
        lessonId: lessonRef(q.lessonId),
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
}

// ---------- Flashcard ----------

export async function generateFlashcards(settings: AISettings, subject: Subject, lesson: Lesson): Promise<Flashcard[]> {
  const r = await callJson(settings, tutorSystem(subject.mode), flashcardsPrompt(subject, lesson), FlashcardsSchema);
  return r.cards
    .filter((c) => c.front.trim() && c.back.trim())
    .map((c) =>
      newCard({ front: c.front, back: c.back, code: c.code ?? undefined, source: "lesson", sourceRef: lesson.id, lessonTitle: lesson.title }),
    );
}

// ---------- Simulazione d'esame ----------

export interface MockExamOptions {
  questionCount: number;
  durationMin: number;
}

export async function generateMockExam(
  settings: AISettings,
  fullSubject: Subject,
  opts: MockExamOptions,
): Promise<MockExam> {
  const subject = coreSubject(fullSubject);
  // I testi d'esame del docente hanno la precedenza: definiscono stile e formato
  const examMaterials = subject.materials.filter((m) => m.kind === "past-exam");
  const pastExams = selectRelevantContext(examMaterials, "", Math.floor(settings.maxContextChars * 0.5));
  const others = subject.materials.filter((m) => m.kind !== "past-exam");
  const topics = subject.blocks.flatMap((b) => b.lessons.filter((l) => l.priority !== "low").map((l) => l.title)).join(" ");
  const context = selectRelevantContext(others, topics, Math.floor(settings.maxContextChars * (pastExams ? 0.3 : 0.6)));
  const r = await callJson(
    settings,
    tutorSystem("exam"),
    mockExamPrompt({ subject, questionCount: opts.questionCount, durationMin: opts.durationMin, pastExams, context }),
    QuizSchema,
  );
  return { id: uid("mock"), createdAt: nowIso(), source: "ai", durationMin: opts.durationMin, questions: toQuizQuestions(r.questions, subject.blocks.flatMap((b) => b.lessons)) };
}

/**
 * Simulazione senza AI: pesca dalle domande degli esamini già generati,
 * coprendo tutti i blocchi a rotazione e mescolando l'ordine.
 */
export function composeOfflineMockExam(subject: Subject, opts: MockExamOptions): MockExam | null {
  const pools = coreSubject(subject).blocks
    .map((b) => coreQuestions(subject, b.quiz?.questions ?? []).sort(() => Math.random() - 0.5))
    .filter((p) => p.length > 0);
  if (!pools.length) return null;
  const picked: QuizQuestion[] = [];
  for (let round = 0; picked.length < opts.questionCount && pools.some((p) => p.length); round++) {
    for (const pool of pools) {
      const q = pool.shift();
      if (q && picked.length < opts.questionCount) picked.push({ ...q, id: uid("q") });
    }
  }
  return {
    id: uid("mock"),
    createdAt: nowIso(),
    source: "offline",
    durationMin: opts.durationMin,
    questions: picked.sort(() => Math.random() - 0.5),
  };
}

/** Voto in trentesimi da una percentuale (31 = 30 e lode). */
export function gradeOutOf30(score: number): number {
  if (score >= 97) return 31;
  return Math.round((score / 100) * 30);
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

// ---------- Ripasso linguaggi ----------

/** Argomenti del ripasso + test di partenza (2 domande per argomento). */
export async function setupLanguageTrack(
  settings: AISettings,
  label: string,
  lessons: string[],
  baseTopics: string[],
): Promise<{ topics: LangTopic[]; diagnostic: NonNullable<LanguageTrack["diagnostic"]> }> {
  const r = await callJson(settings, languageSystem(label), languageSetupPrompt({ language: label, lessons, baseTopics }), LanguageSetupSchema);
  const topics: LangTopic[] = [];
  const questions: QuizQuestion[] = [];
  const topicOf: Record<string, string> = {};
  for (const t of r.topics) {
    const topic: LangTopic = { id: uid("t"), title: t.title.trim(), mastery: 0, assessed: false };
    topics.push(topic);
    for (const q of toQuizQuestions(t.questions).slice(0, 2)) {
      questions.push(q);
      topicOf[q.id] = topic.id;
    }
  }
  return { topics, diagnostic: { questions, topicOf } };
}

export async function generateCheatSheet(settings: AISettings, label: string, topic: LangTopic): Promise<string> {
  const r = await callJson(
    settings,
    languageSystem(label),
    cheatSheetPrompt({ language: label, topic: topic.title, weak: topic.assessed && topic.mastery < 40 }),
    SheetSchema,
  );
  return r.markdown;
}

export async function generateDrills(
  settings: AISettings,
  track: LanguageTrack,
  label: string,
  topics: { topic: LangTopic; level: 1 | 2 | 3 }[],
  count: number,
): Promise<Drill[]> {
  const r = await callJson(
    settings,
    languageSystem(label),
    drillsPrompt({
      language: label,
      topics: topics.map(({ topic, level }) => ({ id: topic.id, title: topic.title, level })),
      count,
      avoid: track.drills.map((d) => d.prompt.slice(0, 100)),
    }),
    DrillsSchema,
  );
  const byId = new Map(topics.map((t) => [t.topic.id, t]));
  return r.drills.map((d, i) => {
    // se il modello sbaglia l'id dell'argomento, si assegna a rotazione
    const t = byId.get(d.topic) ?? topics[i % topics.length];
    return {
      id: uid("drill"),
      topicId: t.topic.id,
      kind: d.kind,
      level: t.level,
      prompt: d.prompt,
      code: d.code ?? "",
      expected: d.expected,
      explanation: d.explanation,
      targetSec: Math.round(d.targetSec),
      createdAt: nowIso(),
    };
  });
}

/** Correzione di un esercizio "write"/"fix" con lo stesso revisore delle lezioni pratiche. */
export async function reviewDrill(settings: AISettings, drill: Drill, language: string, code: string): Promise<CodeReview> {
  const pseudoLesson: Lesson = {
    id: drill.id,
    title: drill.kind === "fix" ? "Correggi il bug" : "Esercizio lampo",
    summary: drill.prompt,
    kind: "coding",
    priority: "medium",
    status: "in-progress",
    content: {
      markdown: "",
      keyPoints: [],
      diagrams: [],
      generatedAt: drill.createdAt,
      exercise: {
        prompt: drill.kind === "fix" ? `${drill.prompt}\n(Il codice di partenza contiene un bug da correggere.)` : drill.prompt,
        language,
        starterCode: drill.code,
        examples: "",
      },
    },
  };
  return reviewCode(settings, "exam", pseudoLesson, language, code, false);
}

export async function generateLanguageFlashcards(
  settings: AISettings,
  label: string,
  topic: LangTopic,
): Promise<Flashcard[]> {
  if (!topic.sheet) return [];
  const r = await callJson(settings, languageSystem(label), languageCardsPrompt({ language: label, topic: topic.title, sheet: topic.sheet }), FlashcardsSchema);
  return r.cards
    .filter((c) => c.front.trim() && c.back.trim())
    .map((c) => newCard({ front: c.front, back: c.back, code: c.code ?? undefined, source: "lesson", sourceRef: topic.id, lessonTitle: `${label} · ${topic.title}` }));
}

// ---------- Spiegalo tu ----------

/**
 * Valuta la rielaborazione scritta dallo studente. Con l'AI: concetti, errori
 * citati e domanda di verifica. Senza AI: stima della copertura dei punti chiave.
 */
export async function evaluateRecall(
  settings: AISettings,
  subject: Subject,
  lesson: Lesson,
  text: string,
  peeks: number,
  aiOnline: boolean,
): Promise<{ result: RecallResult; aiError?: string }> {
  let aiError: string | undefined;
  if (aiOnline) {
    try {
      const r = await callJson(settings, tutorSystem(subject.mode), recallPrompt({ subject, lesson, text, peeks }), RecallSchema);
      return {
        result: {
          score: Math.round(r.score),
          summary: r.summary,
          concepts: r.concepts,
          misconceptions: r.misconceptions.filter((m) => m.correction.trim()),
          strengths: r.strengths.filter(Boolean),
          followUp: r.followUp ?? undefined,
          gradedBy: "ai",
        },
      };
    } catch (err) {
      aiError = (err as Error).message;
    }
  }
  return { result: offlineRecall(lesson, text), aiError };
}

function offlineRecall(lesson: Lesson, text: string): RecallResult {
  const points = lesson.content?.keyPoints.length ? lesson.content.keyPoints : [lesson.summary].filter(Boolean);
  const concepts = points.map((kp) => {
    const sim = keywordSimilarity(text, kp);
    const status = sim >= 0.6 ? ("ok" as const) : sim >= 0.3 ? ("partial" as const) : ("missing" as const);
    return {
      concept: kp,
      status,
      comment: status === "ok" ? "Ritrovo le idee chiave di questo punto." : status === "partial" ? "Ne parli solo in parte." : "Non lo trovo nel tuo testo.",
    };
  });
  const avg = concepts.reduce((n, c) => n + (c.status === "ok" ? 1 : c.status === "partial" ? 0.5 : 0), 0) / Math.max(1, concepts.length);
  return {
    score: Math.round(avg * 100),
    summary:
      "Stima offline: controllo solo quali punti chiave compaiono nel tuo testo, non se la logica è corretta. Per una valutazione vera attiva il motore AI.",
    concepts,
    misconceptions: [],
    strengths: [],
    gradedBy: "offline-heuristic",
  };
}

/** Corregge la risposta alla domanda di verifica (AI, con stima offline di riserva). */
export async function gradeFollowUp(
  settings: AISettings,
  mode: StudyMode,
  followUp: { question: string; expected: string },
  answer: string,
  aiOnline: boolean,
): Promise<{ score: number; feedback: string }> {
  const q: QuizQuestion = { id: "fu", type: "open", prompt: followUp.question, expected: followUp.expected, explanation: "", points: 1 };
  const r = await gradeQuiz(settings, mode, { questions: [q], passThreshold: 0.6, generatedAt: nowIso() }, { fu: answer }, aiOnline);
  return { score: r.results[0].score, feedback: r.results[0].feedback };
}

/** Gli errori di comprensione diventano flashcard. */
export function cardsFromRecall(lesson: Lesson, result: RecallResult): Flashcard[] {
  const cards = result.misconceptions.map((m, i) =>
    newCard({
      front: m.quote ? `Cosa c'è di sbagliato in: "${m.quote}"?` : `Correggi l'errore su "${lesson.title}"`,
      back: m.correction,
      source: "quiz-error",
      sourceRef: `recall:${lesson.id}:${i}:${truncate(m.quote || m.correction, 40)}`,
      lessonTitle: lesson.title,
    }),
  );
  for (const c of result.concepts.filter((c) => c.status === "wrong")) {
    cards.push(
      newCard({
        front: `Spiega correttamente: ${c.concept}`,
        back: c.comment,
        source: "quiz-error",
        sourceRef: `recall:${lesson.id}:${truncate(c.concept, 40)}`,
        lessonTitle: lesson.title,
      }),
    );
  }
  return cards;
}
