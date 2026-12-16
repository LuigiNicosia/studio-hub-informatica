"use client";

import Link from "next/link";
import { BookOpen } from "lucide-react";
import type { QuestionResult, QuestionSkill, QuizQuestion, Subject } from "@/lib/types";
import { ProgressBar } from "./ui";

const SKILL_LABEL: Record<QuestionSkill, string> = { recall: "Memoria", reasoning: "Ragionamento", transfer: "Applicazione a casi nuovi" };

/** Punteggio diviso per abilità; le domande senza skill (quelle più vecchie) non contano. */
export function SkillBreakdown({ questions, results }: { questions: QuizQuestion[]; results: QuestionResult[] }) {
  const byId = new Map(results.map((r) => [r.questionId, r]));
  const rows = (Object.keys(SKILL_LABEL) as QuestionSkill[]).flatMap((skill) => {
    const qs = questions.filter((q) => q.skill === skill && byId.has(q.id));
    if (!qs.length) return [];
    const total = qs.reduce((n, q) => n + q.points, 0);
    const earned = qs.reduce((n, q) => n + byId.get(q.id)!.score * q.points, 0);
    return [{ skill, count: qs.length, percent: total ? Math.round((earned / total) * 100) : 0 }];
  });
  if (!rows.length) return null;
  return (
    <div className="grid w-full gap-3 border-t border-zinc-800 pt-3 sm:grid-cols-3">
      {rows.map((r) => (
        <div key={r.skill} className="space-y-1 text-xs">
          <div className="flex justify-between gap-2">
            <span className="text-zinc-400">
              {SKILL_LABEL[r.skill]} <span className="text-zinc-600">({r.count})</span>
            </span>
            <span className="font-medium tabular-nums text-zinc-200">{r.percent}%</span>
          </div>
          <ProgressBar percent={r.percent} size="sm" />
        </div>
      ))}
    </div>
  );
}

/** Rimando alla lezione da cui nasce la domanda. */
export function QuestionLessonLink({ subject, question }: { subject: Subject; question: QuizQuestion }) {
  const lesson = question.lessonId ? subject.blocks.flatMap((b) => b.lessons).find((l) => l.id === question.lessonId) : undefined;
  if (!lesson) return null;
  return (
    <Link href={`/subject/${subject.id}/lesson/${lesson.id}`} className="inline-flex items-center gap-1 text-xs text-indigo-300 hover:underline">
      <BookOpen className="h-3.5 w-3.5" /> Ripassa la lezione: {lesson.title}
    </Link>
  );
}
