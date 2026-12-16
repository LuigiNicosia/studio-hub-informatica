"use client";

import { create } from "zustand";
import {
  DEFAULT_PREFS,
  DEFAULT_SETTINGS,
  type StudyPrefs,
  type AISettings,
  type Block,
  type Database,
  type Lesson,
  type QuizAttempt,
  type Flashcard,
  type LanguageTrack,
  type Subject,
} from "./types";
import { nowIso } from "./utils";

export interface AIStatusState {
  checked: boolean;
  checking: boolean;
  online: boolean;
  message: string;
  model?: string;
  models?: string[];
}

type SaveState = "idle" | "saving" | "saved" | "error";

interface StoreState {
  loaded: boolean;
  loadError: string | null;
  saveState: SaveState;
  subjects: Subject[];
  settings: AISettings;
  ai: AIStatusState;

  load: () => Promise<void>;
  refreshAIStatus: () => Promise<AIStatusState>;
  /**
   * Salva subito le impostazioni e attende il server, che può correggerle.
   * apiKey: testo = sostituisci la chiave, null = cancellala, assente = non toccarla.
   */
  saveSettings: (settings: AISettings, apiKey?: string | null) => Promise<{ settings: AISettings; warnings: string[] }>;
  /** Importa un backup passando dalla validazione del server */
  importBackup: (data: unknown) => Promise<void>;
  replaceAll: (db: Pick<Database, "subjects" | "settings"> & { prefs?: StudyPrefs; languages?: LanguageTrack[] }) => void;
  prefs: StudyPrefs;
  updatePrefs: (patch: Partial<StudyPrefs>) => void;

  addSubject: (s: Subject) => void;
  deleteSubject: (id: string) => void;
  updateSubject: (id: string, fn: (s: Subject) => Subject) => void;
  updateBlock: (subjectId: string, blockId: string, fn: (b: Block) => Block) => void;
  updateLesson: (subjectId: string, lessonId: string, fn: (l: Lesson) => Lesson) => void;
  setLessonStatus: (subjectId: string, lessonId: string, status: Lesson["status"]) => void;
  addAttempt: (subjectId: string, blockId: string, attempt: QuizAttempt) => void;
  /** ownerId: id di una materia o di un percorso di ripasso linguaggio */
  addFlashcards: (ownerId: string, cards: Flashcard[]) => void;
  updateFlashcard: (ownerId: string, card: Flashcard) => void;
  removeFlashcard: (ownerId: string, cardId: string) => void;

  languages: LanguageTrack[];
  addLanguage: (t: LanguageTrack) => void;
  updateLanguage: (id: string, fn: (t: LanguageTrack) => LanguageTrack) => void;
  deleteLanguage: (id: string) => void;
}

// ---------- helper immutabili ----------

function mapLessonInSubject(s: Subject, lessonId: string, fn: (l: Lesson) => Lesson): Subject {
  let touched = false;
  const blocks = s.blocks.map((b) => {
    if (!b.lessons.some((l) => l.id === lessonId)) return b;
    touched = true;
    return { ...b, lessons: b.lessons.map((l) => (l.id === lessonId ? fn(l) : l)) };
  });
  return touched ? { ...s, blocks } : s;
}

// ---------- persistenza ----------

let saveTimer: ReturnType<typeof setTimeout> | null = null;

function snapshot(state: StoreState): Database {
  return { version: 1, subjects: state.subjects, settings: state.settings, prefs: state.prefs, languages: state.languages };
}

interface SaveResult {
  settings: AISettings;
  warnings: string[];
}

/** Invia JSON al server e restituisce la risposta, o lancia il messaggio d'errore del server. */
async function sendJson<T>(method: "PUT" | "POST", url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data;
}

// Le scritture partono una alla volta, così un autosave lento non può arrivare
// dopo un salvataggio delle impostazioni e riportare i valori vecchi.
let writing: Promise<unknown> = Promise.resolve();

function enqueue<T>(job: () => Promise<T>): Promise<T> {
  const run = writing.then(job);
  writing = run.catch(() => {});
  return run;
}

/** La chiave viaggia solo quando l'utente la cambia: gli autosave non la contengono mai. */
async function persist(get: () => StoreState, set: (p: Partial<StoreState>) => void, apiKey?: string | null): Promise<SaveResult> {
  set({ saveState: "saving" });
  try {
    const db = snapshot(get());
    const body = apiKey === undefined ? db : { ...db, settings: { ...db.settings, anthropicApiKey: apiKey } };
    const saved = await sendJson<SaveResult>("PUT", "/api/db", body);
    set({ saveState: "saved" });
    return saved;
  } catch (err) {
    set({ saveState: "error" });
    throw err;
  }
}

export const useStore = create<StoreState>()((set, get) => {
  const cancelTimer = () => {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = null;
  };

  const scheduleSave = () => {
    if (!get().loaded) return;
    cancelTimer();
    saveTimer = setTimeout(() => {
      saveTimer = null;
      // L'errore è già segnalato da saveState
      enqueue(() => persist(get, set)).catch(() => {});
    }, 700);
  };

  /** Applica una modifica e programma il salvataggio. */
  const commit = (partial: Partial<StoreState> | ((s: StoreState) => Partial<StoreState>)) => {
    set(partial);
    scheduleSave();
  };

  /** Le flashcard possono stare in una materia o in un percorso linguaggio. */
  const updateDeck = (ownerId: string, fn: (cards: Flashcard[]) => Flashcard[]) => {
    if (get().subjects.some((x) => x.id === ownerId)) {
      get().updateSubject(ownerId, (s) => ({ ...s, flashcards: fn(s.flashcards ?? []) }));
    } else {
      get().updateLanguage(ownerId, (t) => ({ ...t, flashcards: fn(t.flashcards ?? []) }));
    }
  };

  if (typeof window !== "undefined") {
    window.addEventListener("beforeunload", () => {
      if (saveTimer && get().loaded) {
        clearTimeout(saveTimer);
        navigator.sendBeacon("/api/db", new Blob([JSON.stringify(snapshot(get()))], { type: "application/json" }));
      }
    });
  }

  return {
    loaded: false,
    loadError: null,
    saveState: "idle",
    subjects: [],
    settings: DEFAULT_SETTINGS,
    prefs: DEFAULT_PREFS,
    languages: [],
    ai: { checked: false, checking: false, online: false, message: "Verifica del motore AI…" },

    async load() {
      try {
        const res = await fetch("/api/db", { cache: "no-store" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const db = (await res.json()) as Database;
        set({
          subjects: db.subjects,
          settings: { ...DEFAULT_SETTINGS, ...db.settings },
          prefs: { ...DEFAULT_PREFS, ...(db.prefs ?? {}) },
          languages: db.languages ?? [],
          loaded: true,
          loadError: null,
        });
      } catch (err) {
        set({ loadError: (err as Error).message, loaded: false });
      }
      void get().refreshAIStatus();
    },

    async refreshAIStatus() {
      set((s) => ({ ai: { ...s.ai, checking: true } }));
      let next: AIStatusState;
      try {
        const res = await fetch("/api/ai/status", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        });
        const data = (await res.json()) as { online?: boolean; message?: string; error?: string; model?: string; models?: string[] };
        next = {
          checked: true,
          checking: false,
          online: !!data.online,
          message: data.message ?? data.error ?? `HTTP ${res.status}`,
          model: data.model,
          models: data.models,
        };
      } catch (err) {
        next = { checked: true, checking: false, online: false, message: `Server dell'app non raggiungibile: ${(err as Error).message}` };
      }
      set({ ai: next });
      return next;
    },

    async saveSettings(settings, apiKey) {
      cancelTimer();
      set({ settings });
      const saved = await enqueue(() => persist(get, set, apiKey));
      const clean = { ...DEFAULT_SETTINGS, ...saved.settings };
      set({ settings: clean });
      return { settings: clean, warnings: saved.warnings };
    },

    async importBackup(data) {
      cancelTimer();
      const db = await enqueue(() => sendJson<Database>("POST", "/api/db/import", data));
      // Un autosave programmato durante l'import riscriverebbe i dati vecchi
      cancelTimer();
      set({ subjects: db.subjects, settings: { ...DEFAULT_SETTINGS, ...db.settings }, prefs: db.prefs, languages: db.languages, saveState: "saved" });
    },

    updatePrefs(patch) {
      commit((s) => ({ prefs: { ...s.prefs, ...patch } }));
    },

    replaceAll(db) {
      commit((s) => ({
        subjects: db.subjects,
        settings: { ...DEFAULT_SETTINGS, ...db.settings },
        prefs: { ...DEFAULT_PREFS, ...(db.prefs ?? s.prefs) },
        languages: db.languages ?? s.languages,
      }));
    },

    addSubject(subject) {
      commit((s) => ({ subjects: [...s.subjects, subject] }));
    },

    deleteSubject(id) {
      commit((s) => ({ subjects: s.subjects.filter((x) => x.id !== id) }));
    },

    updateSubject(id, fn) {
      commit((s) => ({ subjects: s.subjects.map((x) => (x.id === id ? fn(x) : x)) }));
    },

    updateBlock(subjectId, blockId, fn) {
      get().updateSubject(subjectId, (s) => ({
        ...s,
        blocks: s.blocks.map((b) => (b.id === blockId ? fn(b) : b)),
      }));
    },

    updateLesson(subjectId, lessonId, fn) {
      get().updateSubject(subjectId, (s) => mapLessonInSubject(s, lessonId, fn));
    },

    setLessonStatus(subjectId, lessonId, status) {
      get().updateLesson(subjectId, lessonId, (l) => ({
        ...l,
        status,
        completedAt: status === "done" ? (l.completedAt ?? nowIso()) : undefined,
      }));
    },

    addAttempt(subjectId, blockId, attempt) {
      get().updateBlock(subjectId, blockId, (b) => ({ ...b, attempts: [...b.attempts, attempt] }));
    },

    addFlashcards(ownerId, cards) {
      if (!cards.length) return;
      updateDeck(ownerId, (list) => [...list, ...cards]);
    },

    updateFlashcard(ownerId, card) {
      updateDeck(ownerId, (list) => list.map((c) => (c.id === card.id ? card : c)));
    },

    removeFlashcard(ownerId, cardId) {
      updateDeck(ownerId, (list) => list.filter((c) => c.id !== cardId));
    },

    addLanguage(track) {
      commit((s) => ({ languages: [...s.languages, track] }));
    },

    updateLanguage(id, fn) {
      commit((s) => ({ languages: s.languages.map((t) => (t.id === id ? fn(t) : t)) }));
    },

    deleteLanguage(id) {
      commit((s) => ({ languages: s.languages.filter((t) => t.id !== id) }));
    },
  };
});

// ---------- selettori ----------

export function findSubject(subjects: Subject[], id: string) {
  return subjects.find((s) => s.id === id);
}

export function findLesson(subject: Subject | undefined, lessonId: string) {
  if (!subject) return undefined;
  for (const block of subject.blocks) {
    const idx = block.lessons.findIndex((l) => l.id === lessonId);
    if (idx !== -1) return { block, lesson: block.lessons[idx], index: idx };
  }
  return undefined;
}

/** Lezione precedente/successiva nell'ordine globale della materia. */
export function neighbours(subject: Subject, lessonId: string) {
  const flat = subject.blocks.flatMap((b) => b.lessons);
  const i = flat.findIndex((l) => l.id === lessonId);
  return { prev: i > 0 ? flat[i - 1] : undefined, next: i >= 0 && i < flat.length - 1 ? flat[i + 1] : undefined };
}
