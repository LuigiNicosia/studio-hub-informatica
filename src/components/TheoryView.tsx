"use client";

import { Brain } from "lucide-react";
import type { Lesson, Subject } from "@/lib/types";
import DiagramPanel from "./DiagramPanel";
import Markdown from "./Markdown";

/** Lezione teorica: spiegazione sintetica a sinistra, illustrazioni a destra. */
export default function TheoryView({ subject, lesson }: { subject: Subject; lesson: Lesson }) {
  const content = lesson.content!;
  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <section className="min-h-0 overflow-y-auto border-zinc-800 p-6 xl:border-r">
        {content.keyPoints.length > 0 && (
          <div className="mb-6 rounded-xl border border-indigo-900/50 bg-indigo-950/20 p-4">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-300">
              <Brain className="h-4 w-4" /> Schema mentale
            </div>
            <ul className="space-y-1.5 text-sm text-zinc-200">
              {content.keyPoints.map((k, i) => (
                <li key={i} className="flex gap-2">
                  <span className="font-mono text-xs text-indigo-400">{String(i + 1).padStart(2, "0")}</span>
                  {k}
                </li>
              ))}
            </ul>
          </div>
        )}
        <Markdown>{content.markdown}</Markdown>
      </section>
      <section className="min-h-0 overflow-y-auto bg-zinc-950/40 p-6">
        <div className="mb-3 text-xs font-semibold uppercase tracking-wider text-zinc-500">Illustrazioni</div>
        <DiagramPanel subjectId={subject.id} mode={subject.mode} lesson={lesson} />
      </section>
    </div>
  );
}
