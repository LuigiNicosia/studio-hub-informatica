"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import clsx from "clsx";
import {
  BookOpen,
  CalendarDays,
  CalendarRange,
  ChevronDown,
  ChevronRight,
  CheckCircle2,
  Circle,
  CircleDot,
  Code2,
  GraduationCap,
  Layers,
  LayoutDashboard,
  NotebookPen,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
  Telescope,
  Trophy,
  Zap,
} from "lucide-react";
import { useStore } from "@/lib/store";
import { blockProgress, subjectProgress } from "@/lib/progress";
import { dueCards } from "@/lib/srs";
import { isExtra } from "@/lib/scope";
import { todayStr } from "@/lib/dates";
import type { Lesson } from "@/lib/types";
import { ProgressBar } from "./ui";
import AIStatusIndicator from "./AIStatusIndicator";
import ThemeToggle from "./ThemeToggle";
import LinkPending from "./LinkPending";

const COLLAPSED_KEY = "studio-hub:sidebar-collapsed";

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

  // La sidebar è montata solo nel browser (AppShell mostra "Caricamento…" finché i dati non arrivano),
  // quindi si può leggere subito la preferenza salvata senza differenze di idratazione.
  const [collapsed, setCollapsed] = useState(() => typeof window !== "undefined" && localStorage.getItem(COLLAPSED_KEY) === "1");
  const toggleCollapsed = useCallback(() => {
    setCollapsed((c) => {
      localStorage.setItem(COLLAPSED_KEY, c ? "0" : "1");
      return !c;
    });
  }, []);

  useEffect(() => {
    if (activeSubjectId) setOpen((o) => ({ ...o, [activeSubjectId]: true }));
  }, [activeSubjectId]);

  // Ctrl+\ (o Cmd+\) apre/chiude la barra, tranne mentre si scrive.
  // Non Ctrl+B: nelle lezioni di programmazione serve già a nascondere la consegna.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key !== "\\") return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.closest(".cm-editor"))) return;
      e.preventDefault();
      toggleCollapsed();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleCollapsed]);

  const navItem = (href: string, active: boolean) =>
    clsx(
      "flex items-center gap-2 rounded-lg px-3 py-2 text-sm transition-colors",
      active ? "bg-zinc-800 text-zinc-50" : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100",
    );

  const railItem = (active: boolean) =>
    clsx(
      "relative flex h-9 w-9 items-center justify-center rounded-lg transition-colors",
      active ? "bg-zinc-800 text-zinc-50" : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100",
    );
  const railSpinner = "absolute -right-0.5 -top-0.5 h-3 w-3";

  if (collapsed) {
    return (
      <aside className="flex w-14 shrink-0 print:hidden flex-col items-center border-r border-zinc-800 bg-zinc-950 py-4">
        <button onClick={toggleCollapsed} className={railItem(false)} title="Apri la barra laterale (Ctrl+\)" aria-label="Apri la barra laterale">
          <PanelLeftOpen className="h-4 w-4" />
        </button>
        <nav className="mt-3 flex flex-col items-center gap-1">
          {[
            { href: "/", Icon: LayoutDashboard, label: "Dashboard avanzamento", active: pathname === "/" },
            { href: "/plan", Icon: CalendarRange, label: "Piano unico", active: pathname === "/plan" },
            { href: "/new", Icon: Plus, label: "Nuova materia", active: pathname === "/new" },
            { href: "/review", Icon: Layers, label: "Ripasso di oggi", active: pathname === "/review" },
            { href: "/languages", Icon: Zap, label: "Ripasso linguaggi", active: pathname.startsWith("/languages") },
            { href: "/summary", Icon: NotebookPen, label: "Riassunto a parole mie", active: pathname === "/summary" },
          ].map(({ href, Icon, label, active }) => (
            <Link key={href} href={href} title={label} aria-label={label} className={railItem(active)}>
              <Icon className="h-4 w-4" />
              {href === "/review" && dueTotal > 0 && (
                <span className="absolute -bottom-0.5 -right-0.5 rounded-full bg-indigo-600 px-1 text-[9px] font-medium leading-tight text-white">
                  {dueTotal}
                </span>
              )}
              <LinkPending className={railSpinner} />
            </Link>
          ))}
        </nav>
        <div className="my-3 h-px w-8 bg-zinc-800" />
        <div className="flex min-h-0 w-full flex-1 flex-col items-center gap-1 overflow-y-auto overflow-x-hidden py-0.5">
          {subjects.map((s) => {
            const p = subjectProgress(s);
            return (
              <Link
                key={s.id}
                href={`/subject/${s.id}`}
                title={`${s.name} · ${p.percent}%`}
                aria-label={s.name}
                className={railItem(activeSubjectId === s.id)}
              >
                {s.mode === "exam" ? <GraduationCap className="h-4 w-4 text-rose-400" /> : <Telescope className="h-4 w-4 text-sky-400" />}
                <span className="absolute inset-x-1.5 bottom-1 h-0.5 overflow-hidden rounded-full bg-zinc-800">
                  <span className="block h-full bg-indigo-400" style={{ width: `${p.percent}%` }} />
                </span>
                <LinkPending className={railSpinner} />
              </Link>
            );
          })}
        </div>
        <div className="mt-3 flex flex-col items-center gap-1 border-t border-zinc-800 pt-3">
          <Link href="/settings" title="Impostazioni" aria-label="Impostazioni" className={railItem(pathname === "/settings")}>
            <Settings className="h-4 w-4" />
            <LinkPending className={railSpinner} />
          </Link>
          {saveState === "error" && <span title="Errore di salvataggio" className="text-xs text-red-400">⚠</span>}
        </div>
      </aside>
    );
  }

  return (
    <aside className="flex w-80 shrink-0 print:hidden flex-col border-r border-zinc-800 bg-zinc-950">
      <div className="flex items-center gap-2 px-5 pb-3 pt-5">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600">
          <GraduationCap className="h-5 w-5" />
        </div>
        <div className="flex-1">
          <div className="text-sm font-semibold">Studio Hub</div>
          <div className="text-xs text-zinc-500">Informatica</div>
        </div>
        <button
          onClick={toggleCollapsed}
          className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-900 hover:text-zinc-100"
          title="Chiudi la barra laterale (Ctrl+\)"
          aria-label="Chiudi la barra laterale"
        >
          <PanelLeftClose className="h-4 w-4" />
        </button>
      </div>

      <nav className="space-y-1 px-3">
        <Link href="/" className={navItem("/", pathname === "/")}>
          <LayoutDashboard className="h-4 w-4" /> <span className="flex-1">Dashboard avanzamento</span>
          <LinkPending />
        </Link>
        <Link href="/plan" className={navItem("/plan", pathname === "/plan")}>
          <CalendarRange className="h-4 w-4" /> <span className="flex-1">Piano unico</span>
          <LinkPending />
        </Link>
        <Link href="/new" className={navItem("/new", pathname === "/new")}>
          <Plus className="h-4 w-4" /> <span className="flex-1">Nuova materia</span>
          <LinkPending />
        </Link>
        <Link href="/review" className={navItem("/review", pathname === "/review")}>
          <Layers className="h-4 w-4" /> <span className="flex-1">Ripasso di oggi</span>
          <LinkPending />
          {dueTotal > 0 && <span className="rounded-full bg-indigo-600 px-2 text-xs font-medium text-white">{dueTotal}</span>}
        </Link>
        <Link href="/languages" className={navItem("/languages", pathname.startsWith("/languages"))}>
          <Zap className="h-4 w-4" /> <span className="flex-1">Ripasso linguaggi</span>
          <LinkPending />
        </Link>
        <Link href="/summary" className={navItem("/summary", pathname === "/summary")}>
          <NotebookPen className="h-4 w-4" /> <span className="flex-1">Riassunto a parole mie</span>
          <LinkPending />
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
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-zinc-100">{s.name}</span>
                    <LinkPending />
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
                        <span className="relative shrink-0">
                          <Icon className="h-3.5 w-3.5" />
                          <LinkPending className="absolute inset-0 bg-zinc-950" />
                        </span>
                        <span className="truncate">{label}</span>
                        {badge > 0 && <span className="rounded-full bg-indigo-600 px-1.5 text-[10px] text-white">{badge}</span>}
                      </Link>
                    ))}
                  </div>
                  {s.blocks.map((b, bi) => {
                    const bp = blockProgress(b, s.mode);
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
                                  <span className="relative shrink-0">
                                    <StatusIcon status={l.status} />
                                    <LinkPending className="absolute inset-0 bg-zinc-950" />
                                  </span>
                                  <span className="min-w-0 flex-1 truncate">{l.title}</span>
                                  {isExtra(s.mode, l) && <span className="shrink-0 text-[10px] text-sky-400">extra</span>}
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
                              <span className="relative shrink-0">
                                <Trophy className={clsx("h-3.5 w-3.5", bp.quizPassed ? "text-emerald-400" : "text-amber-500/70")} />
                                <LinkPending className="absolute inset-0 bg-zinc-950" />
                              </span>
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
            <LinkPending />
          </Link>
          <span className="pr-2 text-[11px] text-zinc-500">
            {saveState === "saving" ? "Salvataggio…" : saveState === "error" ? "⚠ errore salvataggio" : saveState === "saved" ? "Salvato" : ""}
          </span>
        </div>
      </div>
    </aside>
  );
}
