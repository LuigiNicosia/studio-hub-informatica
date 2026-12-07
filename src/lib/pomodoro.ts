"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Lesson } from "./types";

// Timer di studio. Due modalità:
// - "pomodoro" (lezioni teoriche): blocchi di lavoro a durata fissa e pause fisse,
//   con una pausa lunga ogni N pomodori;
// - "flow" (lezioni pratiche): cronometro del tempo di concentrazione; a fine
//   lezione la pausa è calcolata in base a quanto e come hai lavorato.
// Lo stato è salvato nel browser (localStorage): ricaricare la pagina non
// azzera il timer e non permette di "scappare" da una pausa in corso.

export type TimerMode = "pomodoro" | "flow";
export type TimerPhase = "idle" | "work" | "break";

export interface TimerContext {
  subjectId?: string;
  lessonId?: string;
  lessonTitle?: string;
}

interface TimerState extends TimerContext {
  mode: TimerMode | null;
  phase: TimerPhase;
  /** Inizio della fase di lavoro (ms epoch) */
  startedAt: number | null;
  /** Se in pausa manuale: istante della pausa */
  pausedAt: number | null;
  /** Totale ms di pausa manuale nella fase di lavoro corrente */
  pausedTotal: number;
  /** Durata del blocco pomodoro (ms) */
  workMs: number;
  breakEndsAt: number | null;
  breakMinutes: number;
  breakKind: "short" | "long" | "practical" | null;
  breakReasons: string[];
  /** Pomodori completati nel ciclo (per la pausa lunga) */
  cycles: number;
  /** Giorno (YYYY-MM-DD) a cui si riferisce focusToday */
  focusDay: string;
  /** Minuti di concentrazione accumulati oggi (tutte le materie) */
  focusToday: number;

  startPomodoro: (ctx: TimerContext, workMin: number) => void;
  startFlow: (ctx: TimerContext) => void;
  pauseWork: () => void;
  resumeWork: () => void;
  /** Termina la fase di lavoro e restituisce i minuti lavorati */
  finishWork: () => number;
  startBreak: (minutes: number, kind: "short" | "long" | "practical", reasons: string[]) => void;
  endBreak: () => void;
  reset: () => void;
}

export function elapsedWorkMs(s: Pick<TimerState, "startedAt" | "pausedAt" | "pausedTotal">, now = Date.now()): number {
  if (!s.startedAt) return 0;
  return Math.max(0, (s.pausedAt ?? now) - s.startedAt - s.pausedTotal);
}

function localDay(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const IDLE = {
  mode: null,
  phase: "idle" as TimerPhase,
  startedAt: null,
  pausedAt: null,
  pausedTotal: 0,
  workMs: 0,
  subjectId: undefined,
  lessonId: undefined,
  lessonTitle: undefined,
};

export const useTimer = create<TimerState>()(
  persist(
    (set, get) => ({
      ...IDLE,
      breakEndsAt: null,
      breakMinutes: 0,
      breakKind: null,
      breakReasons: [],
      cycles: 0,
      focusDay: localDay(),
      focusToday: 0,

      startPomodoro(ctx, workMin) {
        set({ ...IDLE, ...ctx, mode: "pomodoro", phase: "work", startedAt: Date.now(), workMs: workMin * 60_000 });
      },
      startFlow(ctx) {
        set({ ...IDLE, ...ctx, mode: "flow", phase: "work", startedAt: Date.now(), workMs: 0 });
      },
      pauseWork() {
        if (get().phase === "work" && !get().pausedAt) set({ pausedAt: Date.now() });
      },
      resumeWork() {
        const { pausedAt, pausedTotal } = get();
        if (pausedAt) set({ pausedAt: null, pausedTotal: pausedTotal + (Date.now() - pausedAt) });
      },
      finishWork() {
        const s = get();
        const minutes = Math.round(elapsedWorkMs(s) / 60_000);
        const day = localDay();
        const base = s.focusDay === day ? s.focusToday : 0;
        set({ focusDay: day, focusToday: base + minutes, startedAt: null, pausedAt: null, pausedTotal: 0 });
        return minutes;
      },
      startBreak(minutes, kind, reasons) {
        set((s) => ({
          phase: "break",
          breakMinutes: minutes,
          breakKind: kind,
          breakReasons: reasons,
          breakEndsAt: Date.now() + minutes * 60_000,
          cycles: kind === "short" ? s.cycles + 1 : kind === "long" ? 0 : s.cycles,
        }));
      },
      endBreak() {
        set({ ...IDLE, breakEndsAt: null, breakKind: null, breakReasons: [] });
      },
      reset() {
        set({ ...IDLE, breakEndsAt: null, breakKind: null, breakReasons: [], cycles: 0 });
      },
    }),
    { name: "studio-hub:timer" },
  ),
);

// ---------- Pausa "su misura" dopo una lezione pratica ----------

export interface PracticalBreakInput {
  focusMin: number;
  lesson?: Lesson;
  /** Minuti di concentrazione già fatti oggi prima di questa sessione */
  focusTodayBefore: number;
  /** Sessione di esercizi: quanti sbagliati sul totale */
  drills?: { wrong: number; total: number };
}

/**
 * Durata della pausa dopo una lezione pratica. Parte dal metodo Flowtime
 * (circa 1 minuto di pausa ogni 5 di lavoro concentrato) e la corregge in base
 * alla fatica: lezioni ad alta priorità, molti tentativi di correzione o codice
 * con errori gravi, e il carico già accumulato nella giornata.
 */
export function practicalBreak({ focusMin, lesson, focusTodayBefore, drills }: PracticalBreakInput): { minutes: number; reasons: string[] } {
  const reasons: string[] = [];
  const base = Math.round(focusMin / 5);
  let minutes = Math.max(5, base);
  reasons.push(
    base >= 5
      ? `${focusMin} min di lavoro concentrato → ${base} min (rapporto 5:1)`
      : `${focusMin} min di lavoro → pausa minima di 5 min`,
  );

  if (lesson?.priority === "high") {
    minutes += 2;
    reasons.push("+2 min: lezione ad alta priorità, più impegnativa");
  }
  const reviews = lesson?.code?.reviews ?? [];
  if (reviews.length >= 3) {
    minutes += 3;
    reasons.push(`+3 min: ${reviews.length} tentativi di correzione, sforzo di debugging`);
  } else if (reviews.some((r) => r.verdict === "wrong")) {
    minutes += 2;
    reasons.push("+2 min: hai affrontato errori impegnativi");
  }
  if (drills && drills.total >= 3 && drills.wrong / drills.total >= 0.5) {
    minutes += 2;
    reasons.push(`+2 min: ${drills.wrong} esercizi su ${drills.total} non riusciti, sforzo mentale alto`);
  }
  const total = focusTodayBefore + focusMin;
  if (total >= 180) {
    minutes += 8;
    reasons.push(`+8 min: oggi hai già ${total} min di studio, la concentrazione cala`);
  } else if (total >= 120) {
    minutes += 4;
    reasons.push(`+4 min: oggi hai già ${total} min di studio`);
  }
  if (minutes > 30) {
    minutes = 30;
    reasons.push("limitata a 30 min: pause più lunghe fanno perdere il filo");
  }
  return { minutes, reasons };
}

// ---------- Avviso sonoro ----------

export function playChime() {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AC();
    [660, 880, 1100].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq;
      osc.type = "sine";
      const t = ctx.currentTime + i * 0.22;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.55);
    });
    setTimeout(() => void ctx.close(), 1500);
  } catch {
    /* audio non disponibile */
  }
}

export function notify(title: string, body: string) {
  if (typeof Notification === "undefined") return;
  if (Notification.permission === "granted") new Notification(title, { body });
}
