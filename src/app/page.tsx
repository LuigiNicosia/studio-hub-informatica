"use client";

import Link from "next/link";
import clsx from "clsx";
import { BookCheck, CalendarClock, Layers, ListChecks, Plus, Target, Trophy } from "lucide-react";
import { useStore } from "@/lib/store";
import { nextLesson, subjectProgress } from "@/lib/progress";
import { formatDate } from "@/lib/utils";
import { dueCards } from "@/lib/srs";
import { formatDay, todayStr } from "@/lib/dates";
import TodayPlan from "@/components/TodayPlan";
import { OfflineNotice } from "@/components/AIStatusIndicator";
import { Badge, Button, Card, ProgressBar } from "@/components/ui";

export default function DashboardPage() {
  const subjects = useStore((s) => s.subjects);
  const languages = useStore((s) => s.languages);

  const totals = subjects.reduce(
    (acc, s) => {
      const p = subjectProgress(s);
      acc.lessonsDone += p.lessonsDone;
      acc.lessonsTotal += p.lessonsTotal;
      acc.quizzesPassed += p.quizzesPassed;
      acc.quizzesTotal += p.quizzesTotal;
      return acc;
    },
    { lessonsDone: 0, lessonsTotal: 0, quizzesPassed: 0, quizzesTotal: 0 },
  );

  const attempts = subjects
    .flatMap((s) => s.blocks.flatMap((b) => b.attempts.map((a) => ({ a, s, b }))))
    .sort((x, y) => y.a.date.localeCompare(x.a.date));
  const avgScore = attempts.length ? Math.round(attempts.reduce((sum, x) => sum + x.a.score, 0) / attempts.length) : null;

  // Blocchi più deboli: miglior punteggio sotto soglia
  const weak = subjects
    .flatMap((s) =>
      s.blocks
        .filter((b) => b.attempts.length && !b.attempts.some((a) => a.passed))
        .map((b) => ({ s, b, best: Math.max(...b.attempts.map((a) => a.score)) })),
    )
    .sort((x, y) => x.best - y.best)
    .slice(0, 5);

  const today = todayStr();
  const exams = subjects
    .filter((s) => s.examDate && s.examDate >= today)
    .sort((a, b) => a.examDate!.localeCompare(b.examDate!));

  const dueTotal = [...subjects, ...languages].reduce((n, s) => n + dueCards(s.flashcards, today).length, 0);

  const stats = [
    { label: "Lezioni completate", value: `${totals.lessonsDone}/${totals.lessonsTotal}`, Icon: BookCheck },
    { label: "Esamini superati", value: `${totals.quizzesPassed}/${totals.quizzesTotal}`, Icon: Trophy },
    { label: "Tentativi esamini", value: String(attempts.length), Icon: ListChecks },
    { label: "Punteggio medio", value: avgScore === null ? "—" : `${avgScore}%`, Icon: Target },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Dashboard avanzamento</h1>
          <p className="text-zinc-400">Il tuo centro di studio per l&apos;Informatica.</p>
        </div>
        <Link href="/new">
          <Button>
            <Plus className="h-4 w-4" /> Nuova materia
          </Button>
        </Link>
      </div>

      <OfflineNotice action="la generazione di nuovi contenuti" />

      {(exams.length > 0 || dueTotal > 0) && (
        <div className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-500">Oggi</h2>
          {dueTotal > 0 && (
            <Link
              href="/review"
              className="flex items-center gap-3 rounded-xl border border-indigo-900 bg-indigo-950/30 px-4 py-3 text-sm hover:border-indigo-700"
            >
              <Layers className="h-4 w-4 text-indigo-300" />
              <span className="flex-1">
                {dueTotal} flashcard da ripassare tra materie e linguaggi
              </span>
              <span className="text-indigo-300">Ripassa ora →</span>
            </Link>
          )}
          <div className="grid gap-4 lg:grid-cols-2">
            {exams.map((s) => (
              <TodayPlan key={s.id} subject={s} compact />
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map(({ label, value, Icon }) => (
          <Card key={label} className="flex items-center gap-4">
            <div className="rounded-lg bg-indigo-600/15 p-2.5">
              <Icon className="h-5 w-5 text-indigo-300" />
            </div>
            <div>
              <div className="text-xl font-semibold tabular-nums">{value}</div>
              <div className="text-xs text-zinc-500">{label}</div>
            </div>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-500">Materie</h2>
          {subjects.length === 0 && (
            <Card className="text-center text-zinc-400">
              Nessuna materia ancora.{" "}
              <Link href="/new" className="text-indigo-300 underline">
                Creane una
              </Link>
              .
            </Card>
          )}
          {subjects.map((s) => {
            const p = subjectProgress(s);
            const nx = nextLesson(s);
            return (
              <Card key={s.id} className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <Link href={`/subject/${s.id}`} className="font-medium hover:text-indigo-300">
                    {s.name}
                  </Link>
                  <Badge tone={s.mode === "exam" ? "red" : "sky"}>{s.mode === "exam" ? "Esame" : "Conoscenza"}</Badge>
                </div>
                <div className="flex items-center gap-3">
                  <ProgressBar percent={p.percent} />
                  <span className="w-10 text-right text-sm tabular-nums">{p.percent}%</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-zinc-500">
                    {p.lessonsDone}/{p.lessonsTotal} lezioni · {p.quizzesPassed}/{p.quizzesTotal} esamini
                  </span>
                  {nx ? (
                    <Link
                      href={nx.lesson ? `/subject/${s.id}/lesson/${nx.lesson.id}` : `/subject/${s.id}/quiz/${nx.block.id}`}
                      className="text-indigo-300 hover:underline"
                    >
                      Prossimo: {nx.lesson ? nx.lesson.title : `esamino "${nx.block.title}"`} →
                    </Link>
                  ) : (
                    <span className="text-emerald-400">Completata 🎉</span>
                  )}
                </div>
              </Card>
            );
          })}
        </div>

        <div className="space-y-6">
          {exams.length > 0 && (
            <div className="space-y-2">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-500">Prossimi esami</h2>
              <Card className="space-y-2 p-4">
                {exams.map((s) => (
                  <Link key={s.id} href={`/subject/${s.id}/calendar`} className="flex items-center gap-2 text-sm hover:text-indigo-300">
                    <CalendarClock className="h-4 w-4 text-amber-400" />
                    <span className="flex-1 truncate">{s.name}</span>
                    <span className="text-zinc-500">{formatDay(s.examDate!, today)}</span>
                  </Link>
                ))}
              </Card>
            </div>
          )}

          {weak.length > 0 && (
            <div className="space-y-2">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-500">Da ripassare</h2>
              <Card className="space-y-2 p-4">
                {weak.map(({ s, b, best }) => (
                  <Link key={b.id} href={`/subject/${s.id}/quiz/${b.id}`} className="block text-sm hover:text-indigo-300">
                    <div className="flex justify-between">
                      <span className="truncate">{b.title}</span>
                      <span className="text-red-400 tabular-nums">{best}%</span>
                    </div>
                    <div className="text-xs text-zinc-500">{s.name}</div>
                  </Link>
                ))}
              </Card>
            </div>
          )}

          <div className="space-y-2">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-500">Storico esamini</h2>
            <Card className="p-4">
              {attempts.length === 0 ? (
                <p className="text-sm text-zinc-500">Nessun tentativo ancora.</p>
              ) : (
                <ul className="space-y-2">
                  {attempts.slice(0, 10).map(({ a, s, b }) => (
                    <li key={a.id}>
                      <Link href={`/subject/${s.id}/quiz/${b.id}`} className="flex items-center gap-2 text-sm hover:text-indigo-300">
                        <span className={clsx("w-11 font-semibold tabular-nums", a.passed ? "text-emerald-400" : "text-red-400")}>{a.score}%</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate">{b.title}</span>
                          <span className="block text-xs text-zinc-500">{formatDate(a.date)}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
