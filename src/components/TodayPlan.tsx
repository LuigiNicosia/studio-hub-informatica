"use client";

import Link from "next/link";
import { useEffect } from "react";
import clsx from "clsx";
import { BookOpen, CalendarClock, CheckCircle2, Circle, GraduationCap, Layers, Repeat, Trophy } from "lucide-react";
import { useStore } from "@/lib/store";
import { isTaskDone, taskMark, todayTasks, type PlanTask } from "@/lib/schedule";
import { diffDays, todayStr } from "@/lib/dates";
import { dueCards } from "@/lib/srs";
import type { PlanTaskKind, Subject } from "@/lib/types";
import { Card } from "./ui";

const ICON: Record<PlanTaskKind, typeof BookOpen> = {
  lesson: BookOpen,
  quiz: Trophy,
  mock: GraduationCap,
  review: Repeat,
  flashcards: Layers,
};

/** "Oggi fai questo": i task del giorno di una materia, da spuntare. */
export default function TodayPlan({ subject, compact = false }: { subject: Subject; compact?: boolean }) {
  const prefs = useStore((s) => s.prefs);
  const updateSubject = useStore((s) => s.updateSubject);
  const today = todayStr();
  const { tasks, fresh } = todayTasks(subject, prefs, today);

  // Fissa il piano di oggi alla prima visualizzazione della giornata
  useEffect(() => {
    if (fresh && subject.examDate) {
      updateSubject(subject.id, (s) => ({ ...s, dayPlan: { date: today, tasks: tasks.map((t) => t.id) } }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fresh, subject.id, subject.examDate, today]);

  if (!subject.examDate) return null;
  const daysLeft = diffDays(today, subject.examDate);
  const done = tasks.filter((t) => isTaskDone(subject, t.id, today)).length;
  const minutes = subject.studyMinutes?.[today] ?? 0;
  const due = dueCards(subject.flashcards, today).length;

  const label = (t: PlanTask) => (t.kind === "flashcards" && due > 0 ? `${t.title} (${due} schede)` : t.title);

  return (
    <Card className={clsx("space-y-3", compact && "p-4")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          {compact && (
            <Link href={`/subject/${subject.id}/calendar`} className="font-medium hover:text-indigo-300">
              {subject.name}
            </Link>
          )}
          <div className="flex items-center gap-2 text-sm text-zinc-400">
            <CalendarClock className="h-4 w-4 text-amber-400" />
            {daysLeft > 0 ? `Esame tra ${daysLeft} ${daysLeft === 1 ? "giorno" : "giorni"}` : daysLeft === 0 ? "Esame oggi!" : "Esame passato"}
            {minutes > 0 && <span>· oggi {minutes} min di studio</span>}
          </div>
        </div>
        {tasks.length > 0 && (
          <span className={clsx("text-sm font-medium", done === tasks.length ? "text-emerald-400" : "text-zinc-300")}>
            {done}/{tasks.length} fatto
          </span>
        )}
      </div>

      {tasks.length === 0 ? (
        <p className="text-sm text-zinc-500">Oggi è un giorno di riposo nel tuo calendario. Ricarica le energie!</p>
      ) : (
        <ul className="space-y-1">
          {tasks.map((t) => {
            const isDone = isTaskDone(subject, t.id, today);
            const Icon = ICON[t.kind];
            return (
              <li key={t.id}>
                <Link
                  href={t.href}
                  className={clsx(
                    "flex items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-zinc-800/60",
                    isDone && "opacity-60",
                  )}
                >
                  {isDone ? <CheckCircle2 className={clsx("h-4 w-4 shrink-0", taskMark(subject, t.id, today) === "passed" ? "text-sky-400" : "text-emerald-400")} /> : <Circle className="h-4 w-4 shrink-0 text-zinc-600" />}
                  <Icon className="h-4 w-4 shrink-0 text-zinc-500" />
                  <span className={clsx("min-w-0 flex-1", isDone && "line-through")}>
                    {label(t)}
                    {t.detail && !compact && <span className="block text-xs text-zinc-500">{t.detail}</span>}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {done === tasks.length && tasks.length > 0 && (
        <p className="text-sm text-emerald-300">Obiettivo di oggi raggiunto. Se ti avanza energia, anticipa qualcosa di domani.</p>
      )}
    </Card>
  );
}
