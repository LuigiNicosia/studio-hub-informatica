"use client";

import Link from "next/link";
import { useEffect, useMemo } from "react";
import clsx from "clsx";
import { AlertTriangle, BookOpen, CalendarRange, CheckCircle2, Circle, Coffee, GraduationCap, Layers, RefreshCw, Repeat, Trophy } from "lucide-react";
import { useStore } from "@/lib/store";
import { buildGlobalSchedule, globalTaskKey, subjectsWithExam, taskMark, todayGlobalTasks, type GlobalTask } from "@/lib/schedule";
import { addDays, diffDays, formatDay, todayStr } from "@/lib/dates";
import type { PlanTaskKind } from "@/lib/types";
import { Button, Card } from "@/components/ui";

const ICON: Record<PlanTaskKind, typeof BookOpen> = { lesson: BookOpen, quiz: Trophy, mock: GraduationCap, review: Repeat, flashcards: Layers };

// Un colore per materia, nell'ordine in cui compaiono nella barra laterale
const COLORS = [
  "bg-indigo-500/15 text-indigo-300",
  "bg-amber-500/15 text-amber-300",
  "bg-rose-500/15 text-rose-300",
  "bg-sky-500/15 text-sky-300",
  "bg-emerald-500/15 text-emerald-300",
  "bg-red-500/15 text-red-300",
];

function duration(min: number): string {
  const h = Math.floor(min / 60);
  return h ? `${h} h${min % 60 ? ` ${min % 60} min` : ""}` : `${min} min`;
}

export default function PlanPage() {
  const subjects = useStore((s) => s.subjects);
  const prefs = useStore((s) => s.prefs);
  const updateSubject = useStore((s) => s.updateSubject);
  const today = todayStr();

  const { tasks, fresh } = useMemo(() => todayGlobalTasks(subjects, prefs, today), [subjects, prefs, today]);

  // Fissa il piano di oggi alla prima visualizzazione della giornata
  useEffect(() => {
    if (!fresh) return;
    for (const s of subjects) {
      const ids = tasks.filter((t) => t.subjectId === s.id).map((t) => t.id);
      updateSubject(s.id, (x) => ({ ...x, globalDayPlan: { date: today, tasks: ids } }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fresh, today]);

  // I prossimi giorni partono da domani e danno per fatto ciò che è previsto oggi
  const upcoming = useMemo(() => {
    const once = tasks.filter((t) => t.kind === "lesson" || t.kind === "quiz" || t.kind === "mock");
    return buildGlobalSchedule(subjects, prefs, addDays(today, 1), new Set(once.map(globalTaskKey)));
  }, [subjects, prefs, today, tasks]);

  const exams = subjectsWithExam(subjects, today);
  const byId = new Map(subjects.map((s) => [s.id, s]));
  const colorOf = (id: string) => COLORS[Math.max(0, subjects.findIndex((s) => s.id === id)) % COLORS.length];
  const markOf = (t: GlobalTask) => taskMark(byId.get(t.subjectId)!, t.id, today);
  const doneCount = tasks.filter((t) => markOf(t) !== "todo").length;
  const minutes = tasks.reduce((n, t) => n + t.minutes, 0);
  const examToday = exams.filter((s) => s.examDate === today);

  const chip = (t: GlobalTask) => (
    <span className={clsx("max-w-40 shrink-0 truncate rounded-md px-2 py-0.5 text-xs font-medium", colorOf(t.subjectId))} title={t.subjectName}>
      {t.subjectName}
    </span>
  );

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-8">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-semibold">
          <CalendarRange className="h-6 w-6 text-amber-400" /> Piano unico
        </h1>
        <p className="mt-1 text-sm text-zinc-400">
          Tutte le materie in un solo calendario: più spazio all&apos;esame più vicino e a dove resta più lavoro. Le materie senza data
          d&apos;esame occupano il tempo libero.{" "}
          <Link href="/settings#studio" className="text-indigo-300 underline">
            Limite giornaliero e giorni di riposo
          </Link>
        </p>
      </div>

      {subjects.length === 0 ? (
        <Card className="text-center text-sm text-zinc-400">
          Nessuna materia.{" "}
          <Link href="/new" className="text-indigo-300 underline">
            Creane una
          </Link>
          .
        </Card>
      ) : (
        <>
          {exams.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {exams.map((s) => {
                const d = diffDays(today, s.examDate!);
                return (
                  <Link key={s.id} href={`/subject/${s.id}/calendar`} className={clsx("rounded-lg px-3 py-1.5 text-sm hover:underline", colorOf(s.id))}>
                    {s.name}: {d === 0 ? "esame oggi" : d === 1 ? "esame domani" : `esame tra ${d} giorni`}
                  </Link>
                );
              })}
            </div>
          ) : (
            <p className="rounded-lg bg-zinc-900 px-4 py-3 text-sm text-zinc-300">
              Nessuna materia ha un esame in programma: imposta la data nel calendario della materia per dare al piano una scadenza.
            </p>
          )}

          {upcoming.overflow.length > 0 && (
            <div className="flex items-start gap-3 rounded-lg bg-amber-950/40 px-4 py-3 text-sm text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                Con il limite di {prefs.maxDailyMinutes} minuti al giorno restano fuori {upcoming.overflow.length} attività prima degli esami (
                {duration(upcoming.overflow.reduce((n, t) => n + t.minutes, 0))}): {upcoming.overflow.slice(0, 4).map((t) => t.title).join(", ")}
                {upcoming.overflow.length > 4 && "…"}. Alza il limite o riduci i giorni di riposo.
              </div>
            </div>
          )}

          <Card className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-semibold">Oggi fai questo</h2>
                {tasks.length > 0 && <p className="text-sm text-zinc-400">Circa {duration(minutes)} in tutto</p>}
              </div>
              <div className="flex items-center gap-3">
                {tasks.length > 0 && (
                  <span className={clsx("text-sm font-medium", doneCount === tasks.length ? "text-emerald-400" : "text-zinc-300")}>
                    {doneCount}/{tasks.length} fatto
                  </span>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  title="Ricalcola il piano di oggi sul lavoro rimasto e sulle impostazioni attuali"
                  onClick={() => subjects.forEach((s) => updateSubject(s.id, (x) => ({ ...x, globalDayPlan: undefined })))}
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Ricalcola
                </Button>
              </div>
            </div>
            {examToday.length > 0 && (
              <p className="text-sm text-rose-300">Oggi hai l&apos;esame di {examToday.map((s) => s.name).join(" e ")}. In bocca al lupo!</p>
            )}
            {tasks.length === 0 ? (
              <p className="text-sm text-zinc-500">Niente in programma per oggi: giorno di riposo o lavoro già finito.</p>
            ) : (
              <ul className="space-y-1">
                {tasks.map((t) => {
                  const mark = markOf(t);
                  const Icon = ICON[t.kind];
                  return (
                    <li key={globalTaskKey(t)}>
                      <Link href={t.href} className={clsx("flex items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-zinc-800/60", mark !== "todo" && "opacity-70")}>
                        {mark === "todo" ? (
                          <Circle className="h-4 w-4 shrink-0 text-zinc-600" />
                        ) : (
                          <CheckCircle2 className={clsx("h-4 w-4 shrink-0", mark === "passed" ? "text-sky-400" : "text-emerald-400")} />
                        )}
                        <Icon className="h-4 w-4 shrink-0 text-zinc-500" />
                        <span className={clsx("min-w-0 flex-1", mark !== "todo" && "line-through")}>
                          {t.title}
                          {t.detail && <span className="block text-xs text-zinc-500">{t.detail}</span>}
                        </span>
                        {chip(t)}
                        <span className="w-16 shrink-0 text-right text-xs tabular-nums text-zinc-500">{t.minutes} min</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="flex flex-wrap gap-4 border-t border-zinc-800 pt-3 text-xs text-zinc-500">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> studiato
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-sky-400" /> esamino o simulazione superati
              </span>
            </div>
          </Card>

          <div className="space-y-2">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-500">Prossimi giorni</h2>
            {upcoming.days
              .filter((d) => upcoming.days.some((x) => x.exams.length) || d.tasks.length > 0)
              .map((d) => (
                <div
                  key={d.date}
                  className={clsx(
                    "flex gap-4 rounded-lg border px-4 py-3",
                    d.exams.length ? "border-rose-900 bg-rose-950/30" : d.rest ? "border-zinc-900 bg-zinc-950" : "border-zinc-800 bg-zinc-900/50",
                  )}
                >
                  <div className="w-24 shrink-0 text-sm font-medium text-zinc-300">
                    {formatDay(d.date, today)}
                    {d.minutes > 0 && <span className="block text-xs font-normal text-zinc-500">{duration(d.minutes)}</span>}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    {d.exams.map((e) => (
                      <div key={e.id} className="flex items-center gap-2 text-sm text-rose-200">
                        <GraduationCap className="h-4 w-4" /> Esame: {e.name}
                      </div>
                    ))}
                    {d.tasks.map((t) => {
                      const Icon = ICON[t.kind];
                      return (
                        <Link key={globalTaskKey(t)} href={t.href} className="flex items-center gap-2 text-sm hover:text-indigo-300">
                          <Icon className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                          <span className="min-w-0 flex-1 truncate">{t.title}</span>
                          {chip(t)}
                        </Link>
                      );
                    })}
                    {d.tasks.length === 0 && d.exams.length === 0 && (
                      <div className="flex items-center gap-2 text-sm text-zinc-600">
                        {d.rest ? (
                          <>
                            <Coffee className="h-4 w-4" /> Riposo
                          </>
                        ) : (
                          "Giorno libero: margine per recuperare"
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))}
          </div>
        </>
      )}
    </div>
  );
}
