import { todayStr } from "./dates";
import { newCard } from "./srs";
import type { Drill, DrillAttempt, Flashcard, LangTopic, LanguageTrack, Subject } from "./types";
import { nowIso, uid } from "./utils";

// Ripasso dei linguaggi di programmazione già studiati: si misura cosa ricordi
// (padronanza per argomento), si ripassa prima il più debole con schede lampo
// ed esercizi a tempo, e le cose sbagliate diventano flashcard.

const ALIASES: Record<string, string> = {
  "c++": "cpp",
  cplusplus: "cpp",
  js: "javascript",
  node: "javascript",
  nodejs: "javascript",
  ts: "typescript",
  py: "python",
  python3: "python",
  "c#": "csharp",
  cs: "csharp",
  golang: "go",
  rs: "rust",
  sh: "bash",
  shell: "bash",
};

export const LANGUAGE_LABEL: Record<string, string> = {
  c: "C",
  cpp: "C++",
  java: "Java",
  python: "Python",
  javascript: "JavaScript",
  typescript: "TypeScript",
  csharp: "C#",
  go: "Go",
  rust: "Rust",
  sql: "SQL",
  bash: "Bash",
  kotlin: "Kotlin",
  php: "PHP",
};

/** Chiave normalizzata di un linguaggio ("C++" → "cpp", "Python 3" → "python"). */
export function normalizeLanguage(raw: string): string {
  const k = raw.trim().toLowerCase().replace(/\s*\d+(\.\d+)*$/, "").replace(/\s+/g, "");
  return ALIASES[k] ?? k;
}

export function languageLabel(key: string): string {
  return LANGUAGE_LABEL[key] ?? key.charAt(0).toUpperCase() + key.slice(1);
}

export interface DetectedLanguage {
  language: string;
  lessonsTotal: number;
  lessonsDone: number;
  /** Titoli delle lezioni pratiche (con la materia), per mirare il ripasso */
  lessons: { subject: string; title: string; done: boolean }[];
}

/** Linguaggi usati nelle lezioni di programmazione delle tue materie. */
export function detectLanguages(subjects: Subject[]): DetectedLanguage[] {
  const map = new Map<string, DetectedLanguage>();
  for (const s of subjects) {
    for (const b of s.blocks) {
      for (const l of b.lessons) {
        const raw = l.code?.language ?? l.content?.exercise?.language;
        if (l.kind !== "coding" || !raw) continue;
        const key = normalizeLanguage(raw);
        if (!key) continue;
        const entry = map.get(key) ?? { language: key, lessonsTotal: 0, lessonsDone: 0, lessons: [] };
        entry.lessonsTotal++;
        if (l.status === "done") entry.lessonsDone++;
        entry.lessons.push({ subject: s.name, title: l.title, done: l.status === "done" });
        map.set(key, entry);
      }
    }
  }
  return [...map.values()].sort((a, b) => b.lessonsDone - a.lessonsDone || b.lessonsTotal - a.lessonsTotal);
}

// ---------- Argomenti di base (usati senza AI) ----------

const TOPICS: Record<string, string[]> = {
  c: [
    "Tipi, variabili e operatori",
    "Controllo di flusso e cicli",
    "Funzioni e passaggio dei parametri",
    "Array e stringhe (char[])",
    "Puntatori e aritmetica dei puntatori",
    "Memoria dinamica: malloc, realloc, free",
    "Struct, typedef ed enum",
    "Liste concatenate e strutture dinamiche",
    "Input/output e file (stdio)",
    "Preprocessore, header e compilazione",
    "Errori tipici: undefined behavior, off-by-one, memory leak",
  ],
  cpp: [
    "Tipi, reference e const",
    "Controllo di flusso e funzioni (overload, default)",
    "Classi: costruttori, distruttori, membri",
    "RAII e smart pointer",
    "Ereditarietà, virtual e polimorfismo",
    "Operatori e regola dei 3/5",
    "STL: vector, map, set, string",
    "Iteratori e algoritmi (<algorithm>)",
    "Template",
    "Eccezioni",
    "Errori tipici: dangling reference, copie inutili, slicing",
  ],
  java: [
    "Tipi primitivi, wrapper e cast",
    "Controllo di flusso e cicli",
    "Classi, oggetti e costruttori",
    "Incapsulamento, static e final",
    "Ereditarietà, interfacce e classi astratte",
    "Polimorfismo e override",
    "Eccezioni checked e unchecked",
    "Collections: List, Set, Map",
    "Generics",
    "Stringhe, StringBuilder ed equals/hashCode",
    "Lambda e Stream API",
  ],
  python: [
    "Tipi built-in e mutabilità",
    "Controllo di flusso e cicli",
    "Liste, tuple, dizionari e set",
    "Comprehension e slicing",
    "Funzioni: default, *args, **kwargs, lambda",
    "Classi, metodi speciali e ereditarietà",
    "Eccezioni e context manager (with)",
    "Iteratori e generatori",
    "Stringhe e f-string",
    "Moduli e libreria standard (collections, itertools)",
    "Errori tipici: default mutabili, copie superficiali, scope",
  ],
  javascript: [
    "Tipi, coercizione e uguaglianza (== vs ===)",
    "let, const e scope",
    "Funzioni, arrow function e this",
    "Closure",
    "Array e metodi (map, filter, reduce)",
    "Oggetti, destructuring e spread",
    "Classi e prototipi",
    "Promise e async/await",
    "Moduli (import/export)",
    "DOM ed eventi",
    "Errori tipici: hoisting, this perso, mutazioni",
  ],
  typescript: [
    "Tipi base, union e literal type",
    "Interfacce e type alias",
    "Funzioni tipizzate e overload",
    "Generics",
    "Narrowing e type guard",
    "Classi e modificatori di accesso",
    "Utility type (Partial, Pick, Record…)",
    "Moduli e configurazione (tsconfig)",
    "Async/await tipizzato",
    "Errori tipici: any, asserzioni, null/undefined",
  ],
  sql: [
    "SELECT, WHERE e ORDER BY",
    "JOIN (inner, left, right)",
    "GROUP BY e HAVING",
    "Funzioni di aggregazione",
    "Sottoquery e EXISTS",
    "INSERT, UPDATE, DELETE",
    "Vincoli e chiavi (PRIMARY, FOREIGN, UNIQUE)",
    "Viste e indici",
    "Transazioni",
    "Errori tipici: NULL, GROUP BY incompleto, prodotto cartesiano",
  ],
};

const GENERIC_TOPICS = [
  "Sintassi di base, tipi e variabili",
  "Controllo di flusso e cicli",
  "Funzioni e parametri",
  "Strutture dati del linguaggio",
  "Stringhe e input/output",
  "Gestione degli errori",
  "Organizzazione del codice (moduli, classi)",
  "Libreria standard",
  "Idiomi del linguaggio",
  "Errori tipici",
];

export function defaultTopics(language: string): LangTopic[] {
  return (TOPICS[language] ?? GENERIC_TOPICS).map((title) => ({ id: uid("t"), title, mastery: 0, assessed: false }));
}

export function newTrack(language: string, topics?: LangTopic[]): LanguageTrack {
  return { id: uid("lang"), language, createdAt: nowIso(), topics: topics ?? defaultTopics(language), drills: [], attempts: [] };
}

// ---------- Padronanza ----------

export type MasteryBand = "new" | "weak" | "recovering" | "mastered";

export function masteryBand(t: LangTopic): MasteryBand {
  if (!t.assessed) return "new";
  if (t.mastery < 40) return "weak";
  if (t.mastery < 75) return "recovering";
  return "mastered";
}

export const BAND_LABEL: Record<MasteryBand, string> = {
  new: "da valutare",
  weak: "da riprendere",
  recovering: "in recupero",
  mastered: "padroneggiato",
};

export function trackMastery(track: LanguageTrack): number {
  if (!track.topics.length) return 0;
  return Math.round(track.topics.reduce((n, t) => n + (t.assessed ? t.mastery : 0), 0) / track.topics.length);
}

/** Padronanza presunta di un argomento non ancora valutato. */
export const UNASSESSED_MASTERY = 30;

/** Argomenti ordinati per urgenza (a parità, resta l'ordine del programma). */
export function weakestTopics(track: LanguageTrack, n: number): LangTopic[] {
  const key = (t: LangTopic) => (t.assessed ? t.mastery : UNASSESSED_MASTERY);
  return [...track.topics].sort((a, b) => key(a) - key(b)).slice(0, n);
}

/** Livello degli esercizi in base alla padronanza: 1 base, 2 intermedio, 3 avanzato. */
export function drillLevel(mastery: number): 1 | 2 | 3 {
  return mastery < 40 ? 1 : mastery < 75 ? 2 : 3;
}

/**
 * Aggiorna la padronanza dopo un esercizio. Contano correttezza, velocità
 * rispetto al tempo obiettivo e difficoltà: tornare "padrone" di un linguaggio
 * significa scrivere giusto E in fretta.
 */
export function applyAttempt(mastery: number, a: { score: number; timeSec: number; targetSec: number; level: 1 | 2 | 3 }): number {
  let delta: number;
  if (a.score >= 0.8) {
    const ratio = a.timeSec / Math.max(1, a.targetSec);
    delta = ratio <= 1 ? 12 : ratio <= 2 ? 8 : 5;
    delta *= a.level === 1 ? 0.7 : a.level === 3 ? 1.3 : 1;
  } else if (a.score >= 0.4) {
    delta = 2;
  } else {
    delta = -8;
  }
  return Math.max(0, Math.min(100, Math.round(mastery + delta)));
}

/** Padronanza iniziale da test di partenza (punteggio medio 0..1 sull'argomento). */
export function masteryFromDiagnostic(score: number): number {
  // il test misura il ricordo, non la velocità: il massimo si raggiunge con la pratica
  return Math.round(10 + score * 65);
}

export const SELF_ASSESS = [
  { label: "Per niente", mastery: 10 },
  { label: "Vagamente", mastery: 35 },
  { label: "Abbastanza", mastery: 55 },
  { label: "Bene", mastery: 75 },
] as const;

/** Velocità: rapporto mediano tempo/obiettivo sugli ultimi esercizi giusti (1 = in linea). */
export function speedRatio(attempts: DrillAttempt[], last = 20): number | null {
  const ok = attempts.filter((a) => a.score >= 0.8).slice(-last);
  if (ok.length < 3) return null;
  const r = ok.map((a) => a.timeSec / Math.max(1, a.targetSec)).sort((x, y) => x - y);
  return r[Math.floor(r.length / 2)];
}

/** Esercizi già generati da ripetere senza AI: prima quelli sbagliati o mai fatti. */
export function offlineDrills(track: LanguageTrack, topicIds: string[] | null, n: number): Drill[] {
  const lastScore = new Map<string, number>();
  for (const a of track.attempts) lastScore.set(a.drillId, a.score);
  return track.drills
    .filter((d) => !topicIds || topicIds.includes(d.topicId))
    .sort((a, b) => (lastScore.get(a.id) ?? -1) - (lastScore.get(b.id) ?? -1))
    .slice(0, n);
}

/** Un esercizio sbagliato diventa una flashcard. */
export function cardFromDrill(track: LanguageTrack, drill: Drill): Flashcard {
  const topic = track.topics.find((t) => t.id === drill.topicId);
  const label = languageLabel(track.language);
  const front =
    drill.kind === "predict"
      ? `Cosa stampa questo codice ${label}?`
      : drill.kind === "fix"
        ? `Trova e correggi il bug (${label}): ${drill.prompt}`
        : `${label}: ${drill.prompt}`;
  const back = `${drill.kind === "predict" ? `Output:\n\`\`\`\n${drill.expected}\n\`\`\`` : `\`\`\`${track.language}\n${drill.expected}\n\`\`\``}\n\n${drill.explanation}`;
  return newCard({
    front,
    back,
    code: drill.kind === "write" ? undefined : drill.code,
    source: "quiz-error",
    sourceRef: drill.id,
    lessonTitle: `${label} · ${topic?.title ?? ""}`,
  });
}

export function minutesToday(track: LanguageTrack): number {
  return track.studyMinutes?.[todayStr()] ?? 0;
}
