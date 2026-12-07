"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import clsx from "clsx";
import {
  BookOpen,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  CheckCircle2,
  Circle,
  CircleDot,
  Code2,
  GraduationCap,
  Layers,
  LayoutDashboard,
  Plus,
  Settings,
  Telescope,
  Trophy,
  Zap,
} from "lucide-react";
import { useStore } from "@/lib/store";
import { blockProgress, subjectProgress } from "@/lib/progress";
import { dueCards } from "@/lib/srs";
import { todayStr } from "@/lib/dates";
import type { Lesson } from "@/lib/types";
import { ProgressBar } from "./ui";
import AIStatusIndicator from "./AIStatusIndicator";
import ThemeToggle from "./ThemeToggle";

function StatusIcon({ status }: { status: Lesson["status"] }) {
  if (status === "done") return <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />;
  if (status === "in-progress") return <CircleDot className="h-3.5 w-3.5 shrink-0 text-amber-400" />;
  return <Circle className="h-3.5 w-3.5 shrink-0 text-zinc-600" />;
}

export default function Sidebar() {
  const subjects = useStore((s) => s.subjects);
  const languages = useStore((s) => s.languages);
  const saveState = useStore((s) => s.saveState);
  const pathname = usePathname();
  const activeSubjectId = pathname.match(/^\/subject\/([^/]+)/)?.[1];
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const today = todayStr();
  const dueTotal = [...subjects, ...languages].reduce((n, s) => n + dueCards(s.flashcards, today).length, 0);

  useEffect(() => {
    if (activeSubjectId) setOpen((o) => ({ ...o, [activeSubjectId]: true }));
  }, [activeSubjectId]);

  const navItem = (href: string, active: boolean) =>
    clsx(
      "flex items-center gap-2 rounded-lg px-3 py-2 text-sm transition-colors",
      active ? "bg-zinc-800 text-zinc-50" : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100",
    );

  return (
    <aside className="flex w-80 shrink-0 flex-col border-r border-zinc-800 bg-zinc-950">
      <div className="flex items-center gap-2 px-5 pb-3 pt-5">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600">
          <GraduationCap className="h-5 w-5" />
        </div>
        <div>
          <div className="text-sm font-semibold">Studio Hub</div>
          <div className="text-xs text-zinc-500">Informatica</div>
        </div>
      </div>

      <nav className="space-y-1 px-3">
        <Link href="/" className={navItem("/", pathname === "/")}>
          <LayoutDashboard className="h-4 w-4" /> Dashboard avanzamento
        </Link>
        <Link href="/new" className={navItem("/new", pathname === "/new")}>
          <Plus className="h-4 w-4" /> Nuova materia
        </Link>
        <Link href="/review" className={navItem("/review", pathname === "/review")}>
          <Layers className="h-4 w-4" /> <span className="flex-1">Ripasso di oggi</span>
          {dueTotal > 0 && <span className="rounded-full bg-indigo-600 px-2 text-xs font-medium text-white">{dueTotal}</span>}
        </Link>
        <Link href="/languages" className={navItem("/languages", pathname.startsWith("/languages"))}>
          <Zap className="h-4 w-4" /> Ripasso linguaggi
        </Link>
      </nav>

      <div className="mt-4 px-5 text-xs font-semibold uppercase tracking-wider text-zinc-500">Materie</div>

      <div className="mt-2 flex-1 space-y-1 overflow-y-auto px-3 pb-4">
        {subjects.length === 0 && <p className="px-3 py-2 text-sm text-zinc-500">Nessuna materia. Creane una!</p>}
        {subjects.map((s) => {
          const p = subjectProgress(s);
          const isOpen = !!open[s.id];
          return (
            <div key={s.id} className={clsx("rounded-lg", activeSubjectId === s.id && "bg-zinc-900/70")}>
              <div className="flex items-start gap-1 px-1 py-2">
                <button
                  onClick={() => setOpen((o) => ({ ...o, [s.id]: !isOpen }))}
                  className="mt-0.5 rounded p-0.5 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
                  aria-label={isOpen ? "Comprimi" : "Espandi"}
                >
                  {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                </button>
                <Link href={`/subject/${s.id}`} className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    {s.mode === "exam" ? (
                      <GraduationCap className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                    ) : (
                      <Telescope className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                    )}
                    <span className="truncate text-sm font-medium text-zinc-100">{s.name}</span>
                  </div>
                  <div className="mt-1.5 flex items-center gap-2">
                    <ProgressBar percent={p.percent} size="sm" />
                    <span className="w-9 text-right text-xs tabular-nums text-zinc-400">{p.percent}%</span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-zinc-500">
                    {p.lessonsDone}/{p.lessonsTotal} lezioni · {p.quizzesPassed}/{p.quizzesTotal} esamini
                  </div>
                </Link>
              </div>

              {isOpen && (
                <div className="space-y-2 pb-2 pl-6 pr-1">
                  <div className="flex gap-1 px-1">
                    {[
                      { href: `/subject/${s.id}/calendar`, Icon: CalendarDays, label: "Calendario", badge: 0 },
                      { href: `/subject/${s.id}/exam`, Icon: GraduationCap, label: "Simulazione", badge: 0 },
                      { href: `/subject/${s.id}/flashcards`, Icon: Layers, label: "Flashcard", badge: dueCards(s.flashcards, today).length },
                    ].map(({ href, Icon, label, badge }) => (
                      <Link
                        key={href}
                        href={href}
                        title={label}
                        className={clsx(
                          "flex flex-1 items-center justify-center gap-1 rounded-md px-1.5 py-1 text-[11px]",
                          pathname === href ? "bg-indigo-600/20 text-indigo-200" : "text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100",
                        )}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{label}</span>
                        {badge > 0 && <span className="rounded-full bg-indigo-600 px-1.5 text-[10px] text-white">{badge}</span>}
                      </Link>
                    ))}
                  </div>
                  {s.blocks.map((b, bi) => {
                    const bp = blockProgress(b);
                    return (
                      <div key={b.id}>
                        <div className="flex items-center justify-between px-2 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                          <span className="truncate">
                            {bi + 1}. {b.title}
                          </span>
                          <span className="tabular-nums">{bp.percent}%</span>
                        </div>
                        <ul className="mt-1 space-y-0.5">
                          {b.lessons.map((l) => {
                            const href = `/subject/${s.id}/lesson/${l.id}`;
                            return (
                              <li key={l.id}>
                                <Link
                                  href={href}
                                  className={clsx(
                                    "flex items-center gap-2 rounded-md px-2 py-1 text-[13px]",
                                    pathname === href ? "bg-indigo-600/20 text-indigo-200" : "text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100",
                                  )}
                                >
                                  <StatusIcon status={l.status} />
                                  <span className="min-w-0 flex-1 truncate">{l.title}</span>
                                  {l.kind === "coding" ? (
                                    <Code2 className="h-3 w-3 shrink-0 text-zinc-600" />
                                  ) : (
                                    <BookOpen className="h-3 w-3 shrink-0 text-zinc-600" />
                                  )}
                                </Link>
                              </li>
                            );
                          })}
                          <li>
                            <Link
                              href={`/subject/${s.id}/quiz/${b.id}`}
                              className={clsx(
                                "flex items-center gap-2 rounded-md px-2 py-1 text-[13px]",
                                pathname === `/subject/${s.id}/quiz/${b.id}`
                                  ? "bg-indigo-600/20 text-indigo-200"
                                  : "text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100",
                              )}
                            >
                              <Trophy className={clsx("h-3.5 w-3.5 shrink-0", bp.quizPassed ? "text-emerald-400" : "text-amber-500/70")} />
                              <span className="flex-1">Esamino del blocco</span>
                              {bp.bestScore !== null && <span className="text-xs tabular-nums text-zinc-500">{bp.bestScore}%</span>}
                            </Link>
                          </li>
                        </ul>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="space-y-2 border-t border-zinc-800 p-3">
        <AIStatusIndicator />
        <div className="flex items-center justify-between px-1">
          <span className="text-xs text-zinc-500">Tema</span>
          <ThemeToggle />
        </div>
        <div className="flex items-center justify-between">
          <Link href="/settings" className={navItem("/settings", pathname === "/settings")}>
            <Settings className="h-4 w-4" /> Impostazioni
          </Link>
          <span className="pr-2 text-[11px] text-zinc-500">
            {saveState === "saving" ? "Salvataggio…" : saveState === "error" ? "⚠ errore salvataggio" : saveState === "saved" ? "Salvato" : ""}
          </span>
        </div>
      </div>
    </aside>
  );
}
