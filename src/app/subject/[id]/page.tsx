"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import clsx from "clsx";
import {
  BookOpen,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Circle,
  CircleDot,
  Code2,
  FileText,
  GraduationCap,
  Layers,
  Pencil,
  Play,
  Plus,
  Target,
  Telescope,
  Trash2,
  Trophy,
} from "lucide-react";
import { findSubject, useStore } from "@/lib/store";
import { blockProgress, nextLesson, subjectProgress } from "@/lib/progress";
import { MATERIAL_KIND_LABEL, type LessonKind } from "@/lib/types";
import { uid } from "@/lib/utils";
import { diffDays, todayStr } from "@/lib/dates";
import { dueCards } from "@/lib/srs";
import { calibration } from "@/lib/confidence";
import { isExtra } from "@/lib/scope";
import TodayPlan from "@/components/TodayPlan";
import { Badge, Button, Card, PriorityBadge, ProgressBar } from "@/components/ui";

export default function SubjectPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const subject = useStore((s) => findSubject(s.subjects, id));
  const deleteSubject = useStore((s) => s.deleteSubject);
  const updateBlock = useStore((s) => s.updateBlock);
  const updateSubject = useStore((s) => s.updateSubject);
  const [newLesson, setNewLesson] = useState<Record<string, { title: string; kind: LessonKind }>>({});

  if (!subject) return <div className="p-10 text-zinc-400">Materia non trovata.</div>;

  const p = subjectProgress(subject);
  const nx = nextLesson(subject);
  const today = todayStr();
  const days = subject.examDate ? diffDays(today, subject.examDate) : null;
  const due = dueCards(subject.flashcards, today).length;
  const calib = calibration(subject);
  const lastMock = (subject.mockExams ?? []).filter((m) => m.attempt).at(-1)?.attempt;
  const tools = [
    {
      href: `/subject/${subject.id}/calendar`,
      Icon: CalendarDays,
      color: "text-amber-400",
      title: "Calendario verso l'esame",
      desc: subject.examDate ? "Cosa fare ogni giorno fino all'esame" : "Imposta la data e ottieni il piano giornaliero",
    },
    {
      href: `/subject/${subject.id}/exam`,
      Icon: GraduationCap,
      color: "text-rose-400",
      title: "Simulazione d'esame",
      desc: lastMock ? `Ultima: ${lastMock.grade === 31 ? "30 e lode" : `${lastMock.grade}/30`}` : "Prova completa a tempo, con voto in trentesimi",
    },
    {
      href: `/subject/${subject.id}/flashcards`,
      Icon: Layers,
      color: "text-indigo-400",
      title: "Flashcard",
      desc: due > 0 ? `${due} da ripassare oggi` : `${subject.flashcards?.length ?? 0} schede · ripasso a intervalli`,
    },
  ];

  function addLesson(blockId: string) {
    const draft = newLesson[blockId];
    if (!subject || !draft?.title.trim()) return;
    updateBlock(subject.id, blockId, (b) => ({
      ...b,
      lessons: [...b.lessons, { id: uid("l"), title: draft.title.trim(), summary: "", kind: draft.kind, priority: "medium", status: "todo" }],
    }));
    setNewLesson((n) => ({ ...n, [blockId]: { title: "", kind: draft.kind } }));
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            {subject.mode === "exam" ? (
              <Badge tone="red">
                <GraduationCap className="h-3.5 w-3.5" /> Esame universitario
              </Badge>
            ) : (
              <Badge tone="sky">
                <Telescope className="h-3.5 w-3.5" /> Conoscenza
              </Badge>
            )}
            {days !== null && (
              <Badge tone={days <= 7 ? "red" : days <= 30 ? "amber" : "zinc"}>
                <CalendarClock className="h-3.5 w-3.5" />
                {days > 0 ? `Esame tra ${days} giorni` : days === 0 ? "Esame oggi!" : "Esame passato"}
              </Badge>
            )}
          </div>
          <h1 className="mt-2 text-2xl font-semibold">{subject.name}</h1>
          {subject.description && <p className="mt-1 text-zinc-400">{subject.description}</p>}
        </div>
        <div className="flex gap-2">
          <Link href={`/subject/${subject.id}/edit`}>
            <Button variant="secondary">
              <Pencil className="h-4 w-4" /> Modifica
            </Button>
          </Link>
          <Button
            variant="ghost"
            onClick={() => {
              if (confirm(`Eliminare definitivamente "${subject.name}" e tutto il suo storico?`)) {
                deleteSubject(subject.id);
                router.push("/");
              }
            }}
          >
            <Trash2 className="h-4 w-4" /> Elimina
          </Button>
        </div>
      </div>

      <Card className="space-y-3">
        <div className="flex items-end justify-between">
          <div>
            <div className="text-3xl font-bold tabular-nums">{p.percent}%</div>
            <div className="text-sm text-zinc-400">
              {p.lessonsDone}/{p.lessonsTotal} lezioni · {p.quizzesPassed}/{p.quizzesTotal} esamini superati
            </div>
          </div>
          {nx && (
            <Link href={nx.lesson ? `/subject/${subject.id}/lesson/${nx.lesson.id}` : `/subject/${subject.id}/quiz/${nx.block.id}`}>
              <Button>
                <Play className="h-4 w-4" /> {nx.lesson ? `Riprendi: ${nx.lesson.title}` : `Esamino: ${nx.block.title}`}
              </Button>
            </Link>
          )}
        </div>
        <ProgressBar percent={p.percent} />
        {calib && (
          <div className="flex flex-wrap items-center gap-2 border-t border-zinc-800 pt-3 text-sm text-zinc-400">
            <Target className="h-4 w-4 text-indigo-400" />
            <span>
              Calibrazione: quando ti dici sicuro hai ragione il{" "}
              <strong className={calib.percent >= 80 ? "text-emerald-400" : calib.percent >= 60 ? "text-amber-300" : "text-red-400"}>{calib.percent}%</strong>{" "}
              delle volte ({calib.correct} su {calib.sure}).
            </span>
          </div>
        )}
      </Card>

      <div className="grid gap-3 md:grid-cols-3">
        {tools.map(({ href, Icon, color, title, desc }) => (
          <Link key={href} href={href} className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4 transition-colors hover:border-zinc-600">
            <div className="flex items-center gap-2 text-sm font-medium">
              <Icon className={clsx("h-4 w-4", color)} /> {title}
            </div>
            <p className="mt-1 text-xs text-zinc-400">{desc}</p>
          </Link>
        ))}
      </div>

      {subject.examDate && days !== null && days >= 0 && <TodayPlan subject={subject} />}

      {subject.analysis && (subject.analysis.summary || subject.analysis.priorities.length > 0) && (
        <Card>
          <h2 className="font-semibold">{subject.mode === "exam" ? "Analisi dell'esame e priorità" : "Percorso"}</h2>
          {subject.analysis.summary && <p className="mt-1 text-sm text-zinc-400">{subject.analysis.summary}</p>}
          {subject.analysis.priorities.length > 0 && (
            <div className="mt-3 grid gap-2 md:grid-cols-2">
              {subject.analysis.priorities.map((pr, i) => (
                <div key={i} className="rounded-lg border border-zinc-800 p-3 text-sm">
                  <div className="flex items-center gap-2">
                    <PriorityBadge priority={pr.weight} />
                    <span className="font-medium">{pr.topic}</span>
                  </div>
                  <p className="mt-1 text-zinc-500">{pr.reason}</p>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      <div className="space-y-4">
        {subject.blocks.map((b, bi) => {
          const bp = blockProgress(b, subject.mode);
          const draft = newLesson[b.id] ?? { title: "", kind: "theory" as LessonKind };
          return (
            <Card key={b.id}>
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-semibold">
                    {bi + 1}. {b.title}
                  </h3>
                  {b.description && <p className="text-sm text-zinc-500">{b.description}</p>}
                </div>
                <div className="w-40 shrink-0">
                  <div className="mb-1 text-right text-xs tabular-nums text-zinc-400">{bp.percent}%</div>
                  <ProgressBar percent={bp.percent} size="sm" />
                </div>
              </div>
              <ul className="mt-3 divide-y divide-zinc-800/70">
                {b.lessons.map((l) => (
                  <li key={l.id}>
                    <Link href={`/subject/${subject.id}/lesson/${l.id}`} className="flex items-center gap-3 rounded-md px-2 py-2 text-sm hover:bg-zinc-800/50">
                      {l.status === "done" ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      ) : l.status === "in-progress" ? (
                        <CircleDot className="h-4 w-4 text-amber-400" />
                      ) : (
                        <Circle className="h-4 w-4 text-zinc-600" />
                      )}
                      {l.kind === "coding" ? <Code2 className="h-4 w-4 text-emerald-500/70" /> : <BookOpen className="h-4 w-4 text-sky-500/70" />}
                      <span className="flex-1">{l.title}</span>
                      {isExtra(subject.mode, l) && <Badge tone="sky">Extra</Badge>}
                      {!l.content && <span className="text-xs text-zinc-600">da generare</span>}
                      <PriorityBadge priority={l.priority} />
                    </Link>
                  </li>
                ))}
                <li>
                  <Link href={`/subject/${subject.id}/quiz/${b.id}`} className="flex items-center gap-3 rounded-md px-2 py-2 text-sm hover:bg-zinc-800/50">
                    <Trophy className={clsx("h-4 w-4", bp.quizPassed ? "text-emerald-400" : "text-amber-500")} />
                    <span className="flex-1 font-medium">
                      Esamino finale del blocco
                      {bp.optional && <span className="ml-2 text-xs font-normal text-zinc-500">facoltativo: solo approfondimenti</span>}
                    </span>
                    {bp.bestScore !== null ? (
                      <Badge tone={bp.quizPassed ? "green" : "red"}>Migliore: {bp.bestScore}%</Badge>
                    ) : (
                      <span className="text-xs text-zinc-600">{b.quiz ? `${b.quiz.questions.length} domande pronte` : "da generare"}</span>
                    )}
                  </Link>
                </li>
              </ul>
              <div className="mt-2 flex items-center gap-2 px-2">
                <input
                  value={draft.title}
                  onChange={(e) => setNewLesson((n) => ({ ...n, [b.id]: { ...draft, title: e.target.value } }))}
                  onKeyDown={(e) => e.key === "Enter" && addLesson(b.id)}
                  placeholder="Aggiungi una lezione a questo blocco…"
                  className="flex-1 rounded-md border border-zinc-800 bg-transparent px-2 py-1 text-sm outline-none focus:border-indigo-500"
                />
                <select
                  value={draft.kind}
                  onChange={(e) => setNewLesson((n) => ({ ...n, [b.id]: { ...draft, kind: e.target.value as LessonKind } }))}
                  className="rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1 text-xs"
                >
                  <option value="theory">Teoria</option>
                  <option value="coding">Programmazione</option>
                </select>
                <Button size="sm" variant="secondary" disabled={!draft.title.trim()} onClick={() => addLesson(b.id)}>
                  <Plus className="h-3.5 w-3.5" />
                </Button>
              </div>
            </Card>
          );
        })}
      </div>

      {subject.materials.length > 0 && (
        <Card>
          <h2 className="mb-2 font-semibold">Materiali caricati</h2>
          <ul className="space-y-1 text-sm">
            {subject.materials.map((m) => (
              <li key={m.id} className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-zinc-500" />
                <span className="flex-1 truncate">{m.name}</span>
                <Badge>{MATERIAL_KIND_LABEL[m.kind]}</Badge>
                <button
                  className="text-zinc-500 hover:text-red-400"
                  title="Rimuovi materiale"
                  onClick={() => updateSubject(subject.id, (s) => ({ ...s, materials: s.materials.filter((x) => x.id !== m.id) }))}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
