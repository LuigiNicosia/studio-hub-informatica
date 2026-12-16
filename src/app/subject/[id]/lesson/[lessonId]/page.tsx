"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { BookOpen, CheckCircle2, ChevronLeft, ChevronRight, Code2, PenLine, RefreshCw, Sparkles, Undo2 } from "lucide-react";
import { findLesson, findSubject, neighbours, useStore } from "@/lib/store";
import { generateLesson } from "@/lib/ai/client";
import { isExtra } from "@/lib/scope";
import type { DayPlan } from "@/lib/types";
import CodingView from "@/components/CodingView";
import TheoryView from "@/components/TheoryView";
import RecallView from "@/components/RecallView";
import { OfflineNotice } from "@/components/AIStatusIndicator";
import { Badge, Button, Card, ErrorBox, PriorityBadge } from "@/components/ui";

export default function LessonPage() {
  const { id, lessonId } = useParams<{ id: string; lessonId: string }>();
  const subject = useStore((s) => findSubject(s.subjects, id));
  const settings = useStore((s) => s.settings);
  const aiOnline = useStore((s) => s.ai.online);
  const updateLesson = useStore((s) => s.updateLesson);
  const updateSubject = useStore((s) => s.updateSubject);
  const setLessonStatus = useStore((s) => s.setLessonStatus);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recall, setRecall] = useState(false);

  const found = findLesson(subject, lessonId);

  // Aprire una lezione con contenuto la segna "in corso"
  useEffect(() => {
    if (subject && found?.lesson.content && found.lesson.status === "todo") {
      setLessonStatus(subject.id, found.lesson.id, "in-progress");
    }
  }, [subject, found?.lesson.content, found?.lesson.status, found?.lesson.id, setLessonStatus]);

  useEffect(() => {
    setError(null);
    // ?spiegalo=1 (dal riassunto) apre direttamente "Spiegalo tu"
    setRecall(new URLSearchParams(window.location.search).has("spiegalo"));
  }, [lessonId]);

  if (!subject || !found) {
    return <div className="p-10 text-zinc-400">Lezione non trovata.</div>;
  }
  const { block, lesson } = found;
  const { prev, next } = neighbours(subject, lesson.id);

  async function generate() {
    if (!subject) return;
    if (lesson.content && !confirm("Rigenerare la lezione? Contenuto e diagrammi attuali verranno sostituiti.")) return;
    setBusy(true);
    setError(null);
    try {
      const content = await generateLesson(settings, subject, block, lesson);
      updateLesson(subject.id, lesson.id, (l) => ({
        ...l,
        content,
        code:
          l.kind === "coding"
            ? { language: content.exercise?.language ?? "python", code: content.exercise?.starterCode ?? "", reviews: [] }
            : l.code,
      }));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const extra = isExtra(subject.mode, lesson);

  function toggleScope() {
    if (!subject) return;
    updateLesson(subject.id, lesson.id, (l) => ({ ...l, scope: extra ? "core" : "extra" }));
    if (extra) return;
    // Diventata facoltativa: esce anche dai piani già fissati per oggi
    const drop = (p?: DayPlan) => p && { ...p, tasks: p.tasks.filter((t) => t !== `lesson:${lesson.id}`) };
    updateSubject(subject.id, (s) => ({ ...s, dayPlan: drop(s.dayPlan), globalDayPlan: drop(s.globalDayPlan) }));
  }

  return (
    <div className="flex h-full flex-col">
      <header className="shrink-0 border-b border-zinc-800 px-6 py-3">
        <div className="flex items-center gap-2 text-xs text-zinc-500">
          <Link href={`/subject/${subject.id}`} className="hover:text-zinc-300">
            {subject.name}
          </Link>
          <span>›</span>
          <span>{block.title}</span>
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          {lesson.kind === "coding" ? <Code2 className="h-5 w-5 text-emerald-400" /> : <BookOpen className="h-5 w-5 text-sky-400" />}
          <h1 className="text-lg font-semibold">{lesson.title}</h1>
          <Badge tone={lesson.kind === "coding" ? "green" : "sky"}>{lesson.kind === "coding" ? "Programmazione" : "Teoria"}</Badge>
          <PriorityBadge priority={lesson.priority} />
          {extra && <Badge tone="sky">Extra</Badge>}
          {subject.mode === "exam" && (
            <button
              onClick={toggleScope}
              className="text-xs text-zinc-500 underline-offset-2 hover:text-zinc-200 hover:underline"
              title={
                extra
                  ? "Riporta la lezione nel programma d'esame: torna nel calendario, negli esamini e nella simulazione"
                  : "Approfondimento facoltativo: resta consultabile ma esce da calendario, esamini e simulazione"
              }
            >
              {extra ? "Riporta nel programma" : "Segna come extra"}
            </button>
          )}
          <div className="flex-1" />
          {lesson.content && (
            <Button
              size="sm"
              variant={recall ? "primary" : "secondary"}
              onClick={() => setRecall((v) => !v)}
              title="Nascondi la lezione e riscrivila con parole tue: l'AI verifica se hai capito la logica"
            >
              <PenLine className="h-3.5 w-3.5" /> {recall ? "Mostra la lezione" : "Spiegalo tu"}
              {!recall && lesson.recalls?.length ? (
                <span className="text-xs opacity-70">· {Math.max(...lesson.recalls.map((r) => r.result.score))}%</span>
              ) : null}
            </Button>
          )}
          {lesson.content && (
            <Button size="sm" variant="ghost" disabled={!aiOnline} loading={busy} onClick={generate} title="Rigenera con AI">
              <RefreshCw className="h-3.5 w-3.5" /> Rigenera
            </Button>
          )}
          {lesson.status === "done" ? (
            <Button size="sm" variant="secondary" onClick={() => setLessonStatus(subject.id, lesson.id, "in-progress")}>
              <Undo2 className="h-3.5 w-3.5" /> Riapri
            </Button>
          ) : (
            <Button size="sm" variant="success" onClick={() => setLessonStatus(subject.id, lesson.id, "done")}>
              <CheckCircle2 className="h-3.5 w-3.5" /> Segna completata
            </Button>
          )}
          <div className="flex items-center">
            <Link href={prev ? `/subject/${subject.id}/lesson/${prev.id}` : "#"} aria-disabled={!prev}>
              <Button size="sm" variant="ghost" disabled={!prev} title={prev?.title}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
            </Link>
            <Link href={next ? `/subject/${subject.id}/lesson/${next.id}` : `/subject/${subject.id}/quiz/${block.id}`}>
              <Button size="sm" variant="ghost" title={next?.title ?? "Esamino del blocco"}>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </Link>
          </div>
        </div>
        {lesson.summary && <p className="mt-1 text-sm text-zinc-400">{lesson.summary}</p>}
        {error && (
          <div className="mt-2">
            <ErrorBox>{error}</ErrorBox>
          </div>
        )}
      </header>

      {!lesson.content ? (
        <div className="flex flex-1 items-start justify-center overflow-y-auto p-10">
          <Card className="max-w-xl space-y-4 text-center">
            <Sparkles className="mx-auto h-8 w-8 text-indigo-400" />
            <h2 className="text-lg font-semibold">Lezione non ancora generata</h2>
            <p className="text-sm text-zinc-400">
              {lesson.kind === "coding"
                ? "Verrà creata una consegna con codice di partenza da risolvere nel mini-IDE, con correzione mirata."
                : "Verrà creata una spiegazione sintetica con diagrammi che illustrano i concetti chiave."}
              {subject.materials.length > 0 && " I tuoi materiali caricati saranno usati come fonte principale."}
            </p>
            <OfflineNotice action="la generazione della lezione" />
            <Button disabled={!aiOnline} loading={busy} onClick={generate}>
              <Sparkles className="h-4 w-4" /> {busy ? "Generazione in corso… (con un modello locale può richiedere qualche minuto)" : "Genera lezione"}
            </Button>
          </Card>
        </div>
      ) : recall ? (
        <RecallView key={lesson.id} subject={subject} lesson={lesson} onExit={() => setRecall(false)} />
      ) : lesson.kind === "coding" ? (
        <CodingView key={lesson.id + lesson.content.generatedAt} subject={subject} block={block} lesson={lesson} />
      ) : (
        <TheoryView subject={subject} lesson={lesson} />
      )}
    </div>
  );
}
