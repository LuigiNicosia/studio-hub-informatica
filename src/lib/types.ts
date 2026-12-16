export type StudyMode = "exam" | "knowledge";
export type LessonKind = "theory" | "coding";
export type LessonStatus = "todo" | "in-progress" | "done";
export type LessonScope = "core" | "extra";
export type Priority = "high" | "medium" | "low";
export type MaterialKind = "material" | "past-exam" | "syllabus" | "notes";

export type OcrMode = "auto" | "always" | "off";

export interface Material {
  id: string;
  name: string;
  kind: MaterialKind;
  text: string;
  addedAt: string;
  pages?: number;
  ocrPages?: number[];
  digest?: string;
}

export interface Diagram {
  id: string;
  title: string;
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
  referenceSolution?: string;
}

export interface LessonContent {
  markdown: string;
  keyPoints: string[];
  diagrams: Diagram[];
  exercise?: CodingExercise;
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
  solution?: string;
  reviewedCode: string;
  createdAt: string;
}

export interface CodeState {
  language: string;
  code: string;
  reviews: CodeReview[];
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
  scope?: LessonScope;
  content?: LessonContent;
  code?: CodeState;
  completedAt?: string;
  recalls?: RecallAttempt[];
  recallDraft?: { text: string; updatedAt: string };
}

export type RecallStatus = "ok" | "partial" | "missing" | "wrong";

export interface RecallConcept {
  concept: string;
  status: RecallStatus;
  comment: string;
}

export interface RecallResult {
  score: number;
  summary: string;
  concepts: RecallConcept[];
  misconceptions: { quote: string; correction: string }[];
  strengths: string[];
  followUp?: { question: string; expected: string };
  gradedBy: "ai" | "offline-heuristic";
}

export interface RecallAttempt {
  id: string;
  date: string;
  text: string;
  peeks: number;
  peekSec: number;
  durationSec: number;
  result: RecallResult;
  followUpAnswer?: string;
  followUpResult?: { score: number; feedback: string };
}

export type QuestionSkill = "recall" | "reasoning" | "transfer";

export type QuestionType = "multiple" | "short" | "open" | "code-output";

export interface QuizQuestion {
  id: string;
  type: QuestionType;
  prompt: string;
  code?: string;
  options?: string[];
  correctIndex?: number;
  expected: string;
  explanation: string;
  points: number;
  skill?: QuestionSkill;
  lessonId?: string;
}

export interface Quiz {
  questions: QuizQuestion[];
  passThreshold: number;
  generatedAt: string;
}

export interface QuestionResult {
  questionId: string;
  score: number;
  correct: boolean;
  feedback: string;
  gradedBy: "auto" | "ai" | "offline-heuristic";
}

export type Confidence = 1 | 2 | 3;

export interface QuizAttempt {
  id: string;
  date: string;
  answers: Record<string, string>;
  results: QuestionResult[];
  score: number;
  passed: boolean;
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
  flashcards?: Flashcard[];
  mockExams?: MockExam[];
  dayPlan?: DayPlan;
  globalDayPlan?: DayPlan;
  studyMinutes?: Record<string, number>;
}

export type FlashcardSource = "lesson" | "quiz-error" | "manual";

export interface Flashcard {
  id: string;
  front: string;
  back: string;
  code?: string;
  source: FlashcardSource;
  sourceRef?: string;
  lessonTitle?: string;
  createdAt: string;
  ease: number;
  interval: number;
  reps: number;
  lapses: number;
  due: string;
  lastReviewed?: string;
}

export interface MockExamAttempt {
  finishedAt: string;
  results: QuestionResult[];
  score: number;
  grade: number;
  passed: boolean;
  timeUsedSec: number;
  autoSubmitted: boolean;
  confidence?: Record<string, Confidence>;
}

export interface MockExam {
  id: string;
  createdAt: string;
  source: "ai" | "offline";
  durationMin: number;
  questions: QuizQuestion[];
  startedAt?: string;
  draft?: Record<string, string>;
  draftConfidence?: Record<string, Confidence>;
  attempt?: MockExamAttempt;
}

export type PlanTaskKind = "lesson" | "quiz" | "mock" | "review" | "flashcards";

export interface DayPlan {
  date: string;
  tasks: string[];
}

export interface StudyPrefs {
  pomodoroWorkMin: number;
  pomodoroShortBreakMin: number;
  pomodoroLongBreakMin: number;
  pomodoroLongEvery: number;
  allowSkipBreak: boolean;
  restWeekdays: number[];
  maxDailyMinutes?: number;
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
  claudeCodePath: string;
  claudeCodeModel: string;
  hasAnthropicKey: boolean;
  anthropicModel: string;
  temperature: number;
  maxTokens: number;
  maxContextChars: number;
}

export type ServerSettings = Omit<AISettings, "hasAnthropicKey"> & { anthropicApiKey: string };

export type DrillKind = "write" | "predict" | "fix";

export interface LangTopic {
  id: string;
  title: string;
  mastery: number;
  assessed: boolean;
  sheet?: string;
  sheetAt?: string;
}

export interface Drill {
  id: string;
  topicId: string;
  kind: DrillKind;
  level: 1 | 2 | 3;
  prompt: string;
  code: string;
  expected: string;
  explanation: string;
  targetSec: number;
  createdAt: string;
}

export interface DrillAttempt {
  drillId: string;
  topicId: string;
  date: string;
  score: number;
  timeSec: number;
  targetSec: number;
}

export interface LanguageTrack {
  id: string;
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
