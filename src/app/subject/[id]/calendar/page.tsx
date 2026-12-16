"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import clsx from "clsx";
import { AlertTriangle, BookOpen, CalendarDays, CalendarRange, CheckCircle2, Coffee, GraduationCap, Layers, Repeat, Trophy } from "lucide-react";
import { findSubject, useStore } from "@/lib/store";
import { buildSchedule, isTaskDone, subjectsWithExam } from "@/lib/schedule";
import { formatDay, todayStr, WEEKDAY_NAMES } from "@/lib/dates";
import type { PlanTaskKind } from "@/lib/types";
import TodayPlan from "@/components/TodayPlan";
import { Card } from "@/components/ui";

const ICON: Record<PlanTaskKind, typeof BookOpen> = {
  lesson: BookOpen,
  quiz: Trophy,
  mock: GraduationCap,
  review: Repeat,
  flashcards: Layers,
};

export default function CalendarPage() {
  const { id } = useParams<{ id: string }>();
  const subject = useStore((s) => findSubject(s.subjects, id));
  const subjects = useStore((s) => s.subjects);
  const prefs = useStore((s) => s.prefs);
  const updateSubject = useStore((s) => s.updateSubject);

  if (!subject) return <div className="p-10 text-zinc-400">Materia non trovata.</div>;

  const today = todayStr();
  const schedule = buildSchedule(subject, prefs, today);

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-8">
      <div>
        <Link href={`/subject/${subject.id}`} className="text-xs text-zinc-500 hover:text-zinc-300">
          {subject.name}
        </Link>
        <h1 className="mt-1 flex items-center gap-2 text-2xl font-semibold">
          <CalendarDays className="h-6 w-6 text-amber-400" /> Calendario verso l&apos;esame
        </h1>
      </div>

      <Card className="flex flex-wrap items-end gap-4">
        <label className="space-y-1 text-sm">
          <span className="text-zinc-400">Data dell&apos;esame</span>
          <input
            type="date"
            min={today}
            value={subject.examDate ?? ""}
            onChange={(e) =>
              // cambiando data si ricalcola anche il piano di oggi
              updateSubject(subject.id, (s) => ({ ...s, examDate: e.target.value || undefined, dayPlan: undefined, globalDayPlan: undefined }))
            }
            className="block rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm outline-none focus:border-indigo-500"
          />
        </label>
        <p className="flex-1 text-sm text-zinc-400">
          Il piano si ricalcola ogni giorno sul lavoro che ti resta: se resti indietro o vai avanti, si adatta da solo.
          {prefs.restWeekdays.length > 0 && ` Giorni di riposo: ${prefs.restWeekdays.map((d) => WEEKDAY_NAMES[d]).join(", ")}.`}{" "}
          <Link href="/settings#studio" className="text-indigo-300 underline">
            Giorni di riposo
          </Link>
        </p>
      </Card>

      {subjectsWithExam(subjects, today).length > 1 && (
        <div className="flex items-start gap-3 rounded-lg bg-indigo-950/40 px-4 py-3 text-sm text-indigo-200">
          <CalendarRange className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Hai più esami in programma e questo calendario considera solo {subject.name}. Per dividere il tempo tra tutte le materie usa il{" "}
            <Link href="/plan" className="font-medium underline">
              piano unico
            </Link>
            .
          </span>
        </div>
      )}

      {schedule.status !== "no-date" && (
        <div
          className={clsx(
            "flex items-start gap-3 rounded-lg px-4 py-3 text-sm",
            schedule.status === "tight" ? "bg-amber-950/40 text-amber-200" : "bg-zinc-900 text-zinc-300",
          )}
        >
          {schedule.status === "tight" ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> : <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />}
          {schedule.message}
        </div>
      )}

      {schedule.status === "no-date" ? (
        <Card className="text-center text-sm text-zinc-400">{schedule.message}</Card>
      ) : (
        <>
          <TodayPlan subject={subject} />

          <div className="space-y-2">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-500">Prossimi giorni</h2>
            {schedule.days
              .filter((d) => d.date !== today)
              .map((d) => (
                <div key={d.date} className={clsx("flex gap-4 rounded-lg border px-4 py-3", d.rest ? "border-zinc-900 bg-zinc-950" : "border-zinc-800 bg-zinc-900/50")}>
                  <div className="w-24 shrink-0 text-sm font-medium text-zinc-300">{formatDay(d.date, today)}</div>
                  {d.rest ? (
                    <div className="flex items-center gap-2 text-sm text-zinc-600">
                      <Coffee className="h-4 w-4" /> Riposo
                    </div>
                  ) : d.tasks.length === 0 ? (
                    <div className="text-sm text-zinc-600">Giorno libero: margine per recuperare</div>
                  ) : (
                    <ul className="min-w-0 flex-1 space-y-1">
                      {d.tasks.map((t) => {
                        const Icon = ICON[t.kind];
                        const done = isTaskDone(subject, t.id, today);
                        return (
                          <li key={t.id}>
                            <Link href={t.href} className={clsx("flex items-center gap-2 text-sm hover:text-indigo-300", done && "text-zinc-600 line-through")}>
                              <Icon className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                              <span className="truncate">{t.title}</span>
                              {t.detail && <span className="hidden truncate text-xs text-zinc-600 md:inline">{t.detail}</span>}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              ))}
            {subject.examDate && (
              <div className="flex gap-4 rounded-lg border border-rose-900 bg-rose-950/30 px-4 py-3">
                <div className="w-24 shrink-0 text-sm font-medium text-rose-200">{formatDay(subject.examDate, today)}</div>
                <div className="flex items-center gap-2 text-sm text-rose-200">
                  <GraduationCap className="h-4 w-4" /> Esame — in bocca al lupo!
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
