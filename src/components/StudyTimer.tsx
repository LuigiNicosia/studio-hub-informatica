"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import { Coffee, Code2, Minimize2, Pause, Play, Square, Timer } from "lucide-react";
import { useStore } from "@/lib/store";
import { elapsedWorkMs, notify, playChime, practicalBreak, useTimer } from "@/lib/pomodoro";
import { todayStr } from "@/lib/dates";
import type { Lesson, Subject } from "@/lib/types";
import { Button } from "./ui";

function fmt(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function findLesson(subjects: Subject[], lessonId?: string): { subject: Subject; lesson: Lesson } | null {
  if (!lessonId) return null;
  for (const subject of subjects) {
    for (const b of subject.blocks) {
      const lesson = b.lessons.find((l) => l.id === lessonId);
      if (lesson) return { subject, lesson };
    }
  }
  return null;
}

const BREAK_TIPS = [
  "Alzati e cammina: il movimento riattiva la concentrazione.",
  "Bevi un bicchiere d'acqua.",
  "Guarda lontano dallo schermo per almeno 20 secondi (regola 20-20-20).",
  "Niente social: lascia riposare l'attenzione, non riempirla.",
  "Fai qualche respiro profondo o allunga collo e spalle.",
];

export default function StudyTimer() {
  const pathname = usePathname();
  const subjects = useStore((s) => s.subjects);
  const prefs = useStore((s) => s.prefs);
  const updateSubject = useStore((s) => s.updateSubject);
  const timer = useTimer();
  const [now, setNow] = useState(() => Date.now());
  const [minimized, setMinimized] = useState(false);
  const handled = useRef<string | null>(null);

  const current = useMemo(() => {
    const m = pathname.match(/^\/subject\/([^/]+)\/lesson\/([^/]+)/);
    return m ? findLesson(subjects, m[2]) : null;
  }, [pathname, subjects]);
  const subjectIdFromPath = pathname.match(/^\/subject\/([^/]+)/)?.[1];

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const logMinutes = useCallback(
    (subjectId: string | undefined, minutes: number) => {
      if (!subjectId || minutes <= 0) return;
      const day = todayStr();
      updateSubject(subjectId, (s) => ({
        ...s,
        studyMinutes: { ...(s.studyMinutes ?? {}), [day]: (s.studyMinutes?.[day] ?? 0) + minutes },
      }));
    },
    [updateSubject],
  );

  const alert = useCallback(
    (title: string, body: string) => {
      if (prefs.sound) playChime();
      notify(title, body);
    },
    [prefs.sound],
  );

  const endFlowWithBreak = useCallback(
    (lesson?: Lesson) => {
      const s = useTimer.getState();
      const before = s.focusDay === todayStr() ? s.focusToday : 0;
      const minutes = s.finishWork();
      logMinutes(s.subjectId, minutes);
      const b = practicalBreak({ focusMin: minutes, lesson, focusTodayBefore: before });
      s.startBreak(b.minutes, "practical", b.reasons);
      alert("Lezione completata: pausa!", `Pausa di ${b.minutes} minuti.`);
    },
    [alert, logMinutes],
  );

  useEffect(() => {
    if (!current || current.lesson.kind !== "coding" || current.lesson.status === "done" || !current.lesson.content) return;
    const s = useTimer.getState();
    if (s.phase === "idle") {
      s.startFlow({ subjectId: current.subject.id, lessonId: current.lesson.id, lessonTitle: current.lesson.title });
    } else if (s.phase === "work" && s.mode === "flow" && s.lessonId !== current.lesson.id) {
      useTimer.setState({ subjectId: current.subject.id, lessonId: current.lesson.id, lessonTitle: current.lesson.title });
    }
  }, [current]);

  useEffect(() => {
    if (timer.mode !== "flow" || timer.phase !== "work" || !timer.lessonId) return;
    const found = findLesson(subjects, timer.lessonId);
    const key = `${timer.lessonId}:${timer.startedAt}`;
    if (found?.lesson.status === "done" && handled.current !== key) {
      handled.current = key;
      endFlowWithBreak(found.lesson);
    }
  }, [subjects, timer.mode, timer.phase, timer.lessonId, timer.startedAt, endFlowWithBreak]);

  useEffect(() => {
    if (timer.mode !== "pomodoro" || timer.phase !== "work" || timer.pausedAt) return;
    if (elapsedWorkMs(timer, now) < timer.workMs) return;
    const s = useTimer.getState();
    const minutes = s.finishWork();
    logMinutes(s.subjectId, minutes);
    const long = (s.cycles + 1) % Math.max(2, prefs.pomodoroLongEvery) === 0;
    const breakMin = long ? prefs.pomodoroLongBreakMin : prefs.pomodoroShortBreakMin;
    s.startBreak(breakMin, long ? "long" : "short", [
      long
        ? `Pausa lunga: hai completato ${prefs.pomodoroLongEvery} pomodori di fila`
        : `Pausa breve dopo un pomodoro da ${prefs.pomodoroWorkMin} min (${s.cycles + 1}/${prefs.pomodoroLongEvery} prima della pausa lunga)`,
    ]);
    alert("Pomodoro completato!", `Pausa di ${breakMin} minuti.`);
  }, [now, timer, prefs, logMinutes, alert]);

  const breakOver = timer.phase === "break" && !!timer.breakEndsAt && now >= timer.breakEndsAt;
  const breakAlerted = useRef<number | null>(null);
  useEffect(() => {
    if (breakOver && breakAlerted.current !== timer.breakEndsAt) {
      breakAlerted.current = timer.breakEndsAt;
      alert("Pausa finita", "Si torna a studiare!");
    }
  }, [breakOver, timer.breakEndsAt, alert]);

  useEffect(() => {
    const base = "Studio Hub · Informatica";
    if (timer.phase === "work") {
      const ms = timer.mode === "pomodoro" ? timer.workMs - elapsedWorkMs(timer, now) : elapsedWorkMs(timer, now);
      document.title = `${timer.pausedAt ? "⏸" : "⏱"} ${fmt(ms)} · ${base}`;
    } else if (timer.phase === "break") {
      document.title = breakOver ? `✅ Pausa finita · ${base}` : `☕ ${fmt((timer.breakEndsAt ?? now) - now)} · ${base}`;
    } else document.title = base;
  }, [now, timer, breakOver]);

  useEffect(() => {
    if (timer.phase !== "break" || breakOver) return;
    const block = (e: KeyboardEvent) => {
      if (e.key === "F5" || (e.ctrlKey && e.key.toLowerCase() === "r")) return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener("keydown", block, true);
    document.body.style.overflow = "hidden";
    (document.activeElement as HTMLElement | null)?.blur?.();
    return () => {
      window.removeEventListener("keydown", block, true);
      document.body.style.overflow = "";
    };
  }, [timer.phase, breakOver]);

  function askNotifications() {
    if (typeof Notification !== "undefined" && Notification.permission === "default") void Notification.requestPermission();
  }

  function startPomodoro() {
    askNotifications();
    const ctx = current
      ? { subjectId: current.subject.id, lessonId: current.lesson.id, lessonTitle: current.lesson.title }
      : { subjectId: subjectIdFromPath };
    timer.startPomodoro(ctx, prefs.pomodoroWorkMin);
  }

  function stopWork() {
    if (timer.mode === "flow") {
      if (!confirm("Terminare la sessione pratica? Partirà la pausa calcolata sul tempo lavorato.")) return;
      endFlowWithBreak(findLesson(subjects, timer.lessonId)?.lesson);
      return;
    }
    if (!confirm("Interrompere il pomodoro? Il tempo fatto viene comunque registrato.")) return;
    const s = useTimer.getState();
    logMinutes(s.subjectId, s.finishWork());
    s.endBreak();
  }

  if (timer.phase === "break") {
    const remaining = (timer.breakEndsAt ?? now) - now;
    const total = timer.breakMinutes * 60_000;
    const pct = total ? Math.min(100, ((total - remaining) / total) * 100) : 100;
    const tip = BREAK_TIPS[Math.floor((timer.breakEndsAt ?? 0) / 1000) % BREAK_TIPS.length];
    return (
      <div className="fixed inset-0 z-[100] flex items-center justify-center bg-zinc-950/95 p-6 backdrop-blur-md" role="dialog" aria-modal>
        <div className="w-full max-w-lg space-y-6 text-center">
          <Coffee className="mx-auto h-12 w-12 text-amber-300" />
          <div>
            <div className="text-sm uppercase tracking-widest text-zinc-500">
              {timer.breakKind === "practical" ? "Pausa dopo la lezione pratica" : timer.breakKind === "long" ? "Pausa lunga" : "Pausa breve"}
            </div>
            <div className="mt-2 font-mono text-7xl font-bold tabular-nums text-zinc-100">{breakOver ? "00:00" : fmt(remaining)}</div>
            <div className="mx-auto mt-4 h-2 w-full overflow-hidden rounded-full bg-zinc-800">
              <div className="h-full rounded-full bg-amber-400 transition-all" style={{ width: `${pct}%` }} />
            </div>
          </div>
          <ul className="space-y-1 text-sm text-zinc-400">
            {timer.breakReasons.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
            <li className="font-medium text-zinc-300">Totale: {timer.breakMinutes} minuti</li>
          </ul>
          {!breakOver && <p className="rounded-lg bg-zinc-900 px-4 py-3 text-zinc-300">{tip}</p>}
          {breakOver ? (
            <div className="flex flex-wrap justify-center gap-2">
              {timer.breakKind !== "practical" && (
                <Button
                  onClick={() => {
                    const ctx = { subjectId: timer.subjectId, lessonId: timer.lessonId, lessonTitle: timer.lessonTitle };
                    useTimer.getState().endBreak();
                    useTimer.getState().startPomodoro(ctx, prefs.pomodoroWorkMin);
                  }}
                >
                  <Play className="h-4 w-4" /> Avvia il prossimo pomodoro
                </Button>
              )}
              <Button variant="secondary" onClick={() => useTimer.getState().endBreak()}>
                Torna all&apos;app
              </Button>
            </div>
          ) : (
            <p className="text-xs text-zinc-600">
              L&apos;app è bloccata fino alla fine della pausa{prefs.allowSkipBreak ? "" : " (puoi permettere di saltarla nelle Impostazioni)"}.
            </p>
          )}
          {!breakOver && prefs.allowSkipBreak && (
            <button
              className="text-xs text-zinc-600 underline hover:text-zinc-400"
              onClick={() => {
                if (confirm("Saltare la pausa? Studiare senza pause riduce la concentrazione.")) useTimer.getState().endBreak();
              }}
            >
              Salta la pausa (sconsigliato)
            </button>
          )}
        </div>
      </div>
    );
  }

  const isTheoryLesson = current?.lesson.kind === "theory";
  if (timer.phase === "idle") {
    if (minimized) return null;
    return (
      <div className="fixed bottom-4 right-4 z-40">
        <button
          onClick={startPomodoro}
          className={clsx(
            "flex items-center gap-2 rounded-full border px-4 py-2 text-sm shadow-lg transition-colors",
            isTheoryLesson
              ? "border-rose-700 bg-rose-950/90 text-rose-100 hover:bg-rose-900"
              : "border-zinc-700 bg-zinc-900/90 text-zinc-300 hover:bg-zinc-800",
          )}
          title="Avvia un pomodoro"
        >
          <Timer className="h-4 w-4" /> Pomodoro {prefs.pomodoroWorkMin}&apos;
        </button>
      </div>
    );
  }

  const elapsed = elapsedWorkMs(timer, now);
  const isPomodoro = timer.mode === "pomodoro";
  const shown = isPomodoro ? timer.workMs - elapsed : elapsed;
  const pct = isPomodoro && timer.workMs ? (elapsed / timer.workMs) * 100 : 0;

  if (minimized) {
    return (
      <div className="fixed bottom-4 right-4 z-40 flex items-center rounded-full border border-zinc-700 bg-zinc-900/95 shadow-lg">
        <button onClick={() => setMinimized(false)} title="Espandi" className="flex items-center gap-2 py-1.5 pl-3 pr-2 font-mono text-sm">
          {isPomodoro ? <Timer className="h-4 w-4 text-rose-400" /> : <Code2 className="h-4 w-4 text-emerald-400" />}
          <span className={clsx(timer.pausedAt && "text-zinc-500")}>{fmt(shown)}</span>
        </button>
        <button
          onClick={() => (timer.pausedAt ? timer.resumeWork() : timer.pauseWork())}
          title={timer.pausedAt ? "Riprendi" : "Metti in pausa"}
          className="mr-1 rounded-full p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
        >
          {timer.pausedAt ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
        </button>
      </div>
    );
  }

  return (
    <div className="fixed bottom-4 right-4 z-40 w-72 rounded-xl border border-zinc-700 bg-zinc-900/95 p-4 shadow-2xl backdrop-blur">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider">
          {isPomodoro ? (
            <span className="flex items-center gap-1.5 text-rose-300">
              <Timer className="h-4 w-4" /> Pomodoro {timer.cycles + 1}/{prefs.pomodoroLongEvery}
            </span>
          ) : (
            <span className="flex items-center gap-1.5 text-emerald-300">
              <Code2 className="h-4 w-4" /> Sessione pratica
            </span>
          )}
        </div>
        <button onClick={() => setMinimized(true)} className="text-zinc-500 hover:text-zinc-200" title="Riduci">
          <Minimize2 className="h-4 w-4" />
        </button>
      </div>
      {timer.lessonTitle && <div className="mt-1 truncate text-xs text-zinc-500">{timer.lessonTitle}</div>}
      {timer.pausedAt && <div className="mt-1 text-xs font-medium text-amber-300">In pausa: il tempo è fermo</div>}
      <div className={clsx("mt-2 font-mono text-4xl font-bold tabular-nums", timer.pausedAt ? "text-zinc-500" : "text-zinc-100")}>
        {fmt(shown)}
      </div>
      {isPomodoro ? (
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-zinc-800">
          <div className="h-full rounded-full bg-rose-500 transition-all" style={{ width: `${Math.min(100, pct)}%` }} />
        </div>
      ) : (
        <p className="mt-1 text-xs text-zinc-500">
          Pausa obbligatoria a fine lezione, calcolata sul tempo lavorato (ora: ~
          {practicalBreak({ focusMin: Math.round(elapsed / 60_000), lesson: findLesson(subjects, timer.lessonId)?.lesson, focusTodayBefore: timer.focusDay === todayStr() ? timer.focusToday : 0 }).minutes}{" "}
          min).
        </p>
      )}
      <div className="mt-3 flex gap-2">
        {timer.pausedAt ? (
          <Button size="sm" onClick={() => timer.resumeWork()}>
            <Play className="h-3.5 w-3.5" /> Riprendi
          </Button>
        ) : (
          <Button size="sm" variant="secondary" onClick={() => timer.pauseWork()}>
            <Pause className="h-3.5 w-3.5" /> Pausa
          </Button>
        )}
        <Button size="sm" variant="ghost" onClick={stopWork}>
          <Square className="h-3.5 w-3.5" /> {isPomodoro ? "Interrompi" : "Termina"}
        </Button>
      </div>
    </div>
  );
}
