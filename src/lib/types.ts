// Modello dati dell'applicazione. Tutto lo stato è serializzabile in JSON
// e viene persistito in data/db.json tramite /api/db.

export type StudyMode = "exam" | "knowledge";
export type LessonKind = "theory" | "coding";
export type LessonStatus = "todo" | "in-progress" | "done";
export type LessonScope = "core" | "extra";
export type Priority = "high" | "medium" | "low";
export type MaterialKind = "material" | "past-exam" | "syllabus" | "notes";

/** auto = OCR solo sulle slide con poco testo o fatte di immagini; always = su tutte; off = mai */
export type OcrMode = "auto" | "always" | "off";

export interface Material {
  id: string;
  name: string;
  kind: MaterialKind;
  /** Testo estratto; per PDF e immagini è diviso in blocchi "[Slide N]" */
  text: string;
  addedAt: string;
  /** Numero di pagine/slide (solo PDF e immagini) */
  pages?: number;
  /** Slide il cui testo è stato letto (anche) con l'OCR */
  ocrPages?: number[];
  /** Sintesi slide per slide prodotta dall'AI (riusata per i piani di materiali lunghi) */
  digest?: string;
}

export interface Diagram {
  id: string;
  title: string;
  /** Sorgente Mermaid */
  mermaid: string;
  caption: string;
  variant: "standard" | "simplified" | "alternative" | "custom";
  createdAt: string;
}

export interface CodingExercise {
  prompt: string;
  language: string;
  starterCode: string;
  examples: string;
  /** Soluzione di riferimento: mostrata solo su richiesta esplicita. */
  referenceSolution?: string;
}

export interface LessonContent {
  markdown: string;
  keyPoints: string[];
  diagrams: Diagram[];
  exercise?: CodingExercise;
  /** "Oltre il programma": approfondimenti facoltativi in Markdown */
  beyond?: string;
  generatedAt: string;
}

export type IssueSeverity = "error" | "warning" | "info";

export interface CodeIssue {
  startLine: number;
  endLine: number;
  severity: IssueSeverity;
  title: string;
  message: string;
  hint: string;
}

export interface CodeReview {
  verdict: "correct" | "partial" | "wrong";
  summary: string;
  issues: CodeIssue[];
  /** Presente solo se l'utente l'ha chiesta. */
  solution?: string;
  reviewedCode: string;
  createdAt: string;
}

export interface CodeState {
  language: string;
  code: string;
  reviews: CodeReview[];
  /** "Sono bloccato": quanti aiuti sono stati chiesti (max 3) e il loro testo, dal livello 1 in su */
  hintsUsed?: number;
  hints?: string[];
}

export interface Lesson {
  id: string;
  title: string;
  summary: string;
  kind: LessonKind;
  priority: Priority;
  status: LessonStatus;
  /** core = programma d'esame (valore predefinito), extra = approfondimento facoltativo */
  scope?: LessonScope;
  content?: LessonContent;
  code?: CodeState;
  completedAt?: string;
  /** "Spiegalo tu": rielaborazioni scritte dallo studente e valutate */
  recalls?: RecallAttempt[];
  /** "Spiegalo tu": testo in corso di scrittura, salvato mentre si scrive */
  recallDraft?: { text: string; updatedAt: string };
}

// ---------- Spiegalo tu (richiamo attivo) ----------

export type RecallStatus = "ok" | "partial" | "missing" | "wrong";

export interface RecallConcept {
  concept: string;
  status: RecallStatus;
  comment: string;
}

export interface RecallResult {
  /** 0..100: quanto la spiegazione dimostra di aver capito la logica */
  score: number;
  summary: string;
  concepts: RecallConcept[];
  /** Affermazioni sbagliate, citate dal testo dello studente, con la correzione */
  misconceptions: { quote: string; correction: string }[];
  strengths: string[];
  /** Domanda di verifica sul punto più debole */
  followUp?: { question: string; expected: string };
  gradedBy: "ai" | "offline-heuristic";
}

export interface RecallAttempt {
  id: string;
  date: string;
  text: string;
  /** Quante volte sono stati aperti gli appunti e per quanti secondi in totale */
  peeks: number;
  peekSec: number;
  durationSec: number;
  result: RecallResult;
  followUpAnswer?: string;
  followUpResult?: { score: number; feedback: string };
}

/** recall = ricordare, reasoning = ragionare sul perché, transfer = applicare a un caso nuovo */
export type QuestionSkill = "recall" | "reasoning" | "transfer";

export type QuestionType = "multiple" | "short" | "open" | "code-output";

export interface QuizQuestion {
  id: string;
  type: QuestionType;
  prompt: string;
  code?: string;
  options?: string[];
  correctIndex?: number;
  /** Risposta di riferimento (testuale) */
  expected: string;
  explanation: string;
  points: number;
  skill?: QuestionSkill;
  /** Lezione da cui nasce la domanda */
  lessonId?: string;
}

export interface Quiz {
  questions: QuizQuestion[];
  passThreshold: number; // 0..1
  generatedAt: string;
}

export interface QuestionResult {
  questionId: string;
  score: number; // 0..1
  correct: boolean;
  feedback: string;
  gradedBy: "auto" | "ai" | "offline-heuristic";
}

/** Sicurezza dichiarata: 1 = tiro a indovinare, 2 = credo, 3 = sicuro */
export type Confidence = 1 | 2 | 3;

export interface QuizAttempt {
  id: string;
  date: string;
  answers: Record<string, string>;
  results: QuestionResult[];
  score: number; // 0..100
  passed: boolean;
  /** Sicurezza per domanda (assente nei tentativi più vecchi) */
  confidence?: Record<string, Confidence>;
}

export interface Block {
  id: string;
  title: string;
  description: string;
  lessons: Lesson[];
  quiz?: Quiz;
  attempts: QuizAttempt[];
}

export interface TopicPriority {
  topic: string;
  weight: Priority;
  reason: string;
}

export interface SubjectAnalysis {
  summary: string;
  priorities: TopicPriority[];
}

export interface Subject {
  id: string;
  name: string;
  description: string;
  mode: StudyMode;
  examDate?: string;
  materials: Material[];
  analysis?: SubjectAnalysis;
  blocks: Block[];
  createdAt: string;
  /** Schede di ripasso a intervalli */
  flashcards?: Flashcard[];
  /** Simulazioni d'esame complete */
  mockExams?: MockExam[];
  /** Piano del giorno, fissato al primo accesso della giornata */
  dayPlan?: DayPlan;
  /** Task di questa materia nel piano unico di oggi (pagina "Piano unico") */
  globalDayPlan?: DayPlan;
  /** Minuti di studio concentrato per giorno (YYYY-MM-DD) */
  studyMinutes?: Record<string, number>;
}

// ---------- Ripasso a intervalli (flashcard, algoritmo SM-2) ----------

export type FlashcardSource = "lesson" | "quiz-error" | "manual";

export interface Flashcard {
  id: string;
  front: string;
  back: string;
  /** Snippet di codice opzionale mostrato sul fronte */
  code?: string;
  source: FlashcardSource;
  /** id della lezione o della domanda da cui nasce la scheda */
  sourceRef?: string;
  lessonTitle?: string;
  createdAt: string;
  /** Fattore di facilità SM-2 (min 1.3) */
  ease: number;
  /** Intervallo attuale in giorni */
  interval: number;
  /** Ripetizioni consecutive corrette */
  reps: number;
  lapses: number;
  /** Data di scadenza (YYYY-MM-DD) */
  due: string;
  lastReviewed?: string;
}

// ---------- Simulazione d'esame ----------

export interface MockExamAttempt {
  finishedAt: string;
  results: QuestionResult[];
  score: number; // 0..100
  grade: number; // voto in trentesimi (0..30, 31 = 30 e lode)
  passed: boolean;
  timeUsedSec: number;
  autoSubmitted: boolean;
  /** Sicurezza per domanda (assente nei tentativi più vecchi) */
  confidence?: Record<string, Confidence>;
}

export interface MockExam {
  id: string;
  createdAt: string;
  source: "ai" | "offline";
  durationMin: number;
  questions: QuizQuestion[];
  /** Impostato quando si avvia il cronometro: sopravvive al ricaricamento della pagina */
  startedAt?: string;
  /** Risposte in corso (salvate mentre scrivi) */
  draft?: Record<string, string>;
  /** Sicurezza scelta finora, salvata insieme alle risposte */
  draftConfidence?: Record<string, Confidence>;
  attempt?: MockExamAttempt;
}

// ---------- Calendario verso l'esame ----------

export type PlanTaskKind = "lesson" | "quiz" | "mock" | "review" | "flashcards";

export interface DayPlan {
  date: string; // YYYY-MM-DD
  /** id dei task, es. "lesson:<id>", "quiz:<blockId>", "mock", "review" */
  tasks: string[];
}

// ---------- Preferenze di studio (timer) ----------

export interface StudyPrefs {
  /** Pomodoro (lezioni teoriche): minuti fissi */
  pomodoroWorkMin: number;
  pomodoroShortBreakMin: number;
  pomodoroLongBreakMin: number;
  pomodoroLongEvery: number;
  /** Se false, le pause non si possono saltare */
  allowSkipBreak: boolean;
  /** Giorni della settimana senza studio nel calendario (0 = domenica) */
  restWeekdays: number[];
  /** Limite di studio al giorno nel piano unico; assente = nessun limite */
  maxDailyMinutes?: number;
  /** Avviso sonoro a fine fase */
  sound: boolean;
}

export const DEFAULT_PREFS: StudyPrefs = {
  pomodoroWorkMin: 25,
  pomodoroShortBreakMin: 5,
  pomodoroLongBreakMin: 15,
  pomodoroLongEvery: 4,
  allowSkipBreak: false,
  restWeekdays: [],
  sound: true,
};

export type AIProvider = "local" | "claude-code" | "anthropic" | "off";

export interface AISettings {
  provider: AIProvider;
  localBaseUrl: string;
  localModel: string;
  /** Comando/percorso della CLI di Claude Code (usa il login dell'abbonamento) */
  claudeCodePath: string;
  /** Alias o nome completo del modello: sonnet, opus, haiku, ... */
  claudeCodeModel: string;
  /** true se una API key è salvata sul server: la chiave non arriva mai al browser */
  hasAnthropicKey: boolean;
  anthropicModel: string;
  temperature: number;
  maxTokens: number;
  /** Quanti caratteri di materiale includere al massimo nei prompt */
  maxContextChars: number;
}

/** Impostazioni come sono salvate in db.json: solo lato server */
export type ServerSettings = Omit<AISettings, "hasAnthropicKey"> & { anthropicApiKey: string };

// ---------- Ripasso linguaggi ----------

/** Tipo di esercizio lampo: scrivere codice, prevedere l'output, correggere un bug */
export type DrillKind = "write" | "predict" | "fix";

export interface LangTopic {
  id: string;
  title: string;
  /** Padronanza stimata 0..100 */
  mastery: number;
  /** true quando la padronanza è stata misurata (test, autovalutazione o esercizi) */
  assessed: boolean;
  /** Scheda lampo in Markdown */
  sheet?: string;
  sheetAt?: string;
}

export interface Drill {
  id: string;
  topicId: string;
  kind: DrillKind;
  level: 1 | 2 | 3;
  prompt: string;
  /** write: codice di partenza · predict: snippet da eseguire a mente · fix: codice con il bug */
  code: string;
  /** predict: output esatto · write/fix: soluzione di riferimento */
  expected: string;
  explanation: string;
  /** Tempo obiettivo in secondi */
  targetSec: number;
  createdAt: string;
}

export interface DrillAttempt {
  drillId: string;
  topicId: string;
  date: string;
  score: number; // 0..1
  timeSec: number;
  targetSec: number;
}

export interface LanguageTrack {
  id: string;
  /** Chiave normalizzata: c, cpp, java, python, javascript, … */
  language: string;
  createdAt: string;
  topics: LangTopic[];
  diagnostic?: {
    questions: QuizQuestion[];
    topicOf: Record<string, string>;
    done?: { date: string; score: number };
  };
  drills: Drill[];
  attempts: DrillAttempt[];
  flashcards?: Flashcard[];
  /** Minuti di pratica per giorno */
  studyMinutes?: Record<string, number>;
}

export interface Database {
  version: 1;
  subjects: Subject[];
  settings: AISettings;
  prefs: StudyPrefs;
  languages: LanguageTrack[];
}

export type ServerDatabase = Omit<Database, "settings"> & { settings: ServerSettings };

export const DEFAULT_SETTINGS: AISettings = {
  provider: "local",
  localBaseUrl: "http://localhost:1234/v1",
  localModel: "",
  claudeCodePath: "claude",
  claudeCodeModel: "sonnet",
  hasAnthropicKey: false,
  anthropicModel: "claude-sonnet-5-5",
  temperature: 0.4,
  maxTokens: 4096,
  maxContextChars: 12000,
};

export const MATERIAL_KIND_LABEL: Record<MaterialKind, string> = {
  material: "Materiale / dispense",
  "past-exam": "Testi d'esame passati",
  syllabus: "Programma del corso",
  notes: "Appunti",
};

export const LANGUAGES = [
  "python",
  "javascript",
  "typescript",
  "java",
  "c",
  "cpp",
  "rust",
  "sql",
] as const;
