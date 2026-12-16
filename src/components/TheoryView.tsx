"use client";

import { Brain, Maximize2, Minimize2 } from "lucide-react";
import clsx from "clsx";
import type { Lesson, Subject } from "@/lib/types";
import BeyondBox from "./BeyondBox";
import DiagramPanel from "./DiagramPanel";
import Markdown from "./Markdown";
import { CollapsedStrip, SplitHandle, leftPaneStyle, useMediaQuery, useSplit } from "./Split";

/** Lezione teorica: spiegazione a sinistra, illustrazioni a destra, con divisore ridimensionabile. */
export default function TheoryView({ subject, lesson }: { subject: Subject; lesson: Lesson }) {
  const content = lesson.content!;
  const wide = useMediaQuery("(min-width: 1280px)");
  const split = useSplit("theory", 0.48);

  const text = (
    <>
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
      <BeyondBox markdown={content.beyond} />
    </>
  );

  const illustrations = (
    <>
      <div className="mb-3 flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Illustrazioni</span>
        {wide && (
          <button
            onClick={() => split.setCollapsed(split.collapsed === "left" ? null : "left")}
            className="flex items-center gap-1 rounded-md px-2 py-1 text-xs text-zinc-500 hover:bg-zinc-900 hover:text-zinc-200"
            title={split.collapsed === "left" ? "Rimetti il testo accanto" : "Illustrazioni a tutto schermo"}
          >
            {split.collapsed === "left" ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            {split.collapsed === "left" ? "Riduci" : "Allarga"}
          </button>
        )}
      </div>
      <DiagramPanel subjectId={subject.id} mode={subject.mode} lesson={lesson} />
    </>
  );

  // Schermo stretto: testo sopra, illustrazioni sotto.
  if (!wide) {
    return (
      <div className="min-h-0 flex-1 overflow-y-auto">
        <section className="p-6">{text}</section>
        <section className="border-t border-zinc-800 bg-zinc-950/40 p-6">{illustrations}</section>
      </div>
    );
  }

  return (
    <div ref={split.containerRef} className="flex min-h-0 flex-1">
      {split.collapsed === "left" ? (
        <CollapsedStrip split={split} side="left" label="spiegazione" />
      ) : (
        <section
          className={clsx("min-h-0 overflow-y-auto p-6", split.collapsed === "right" ? "flex-1" : "shrink-0")}
          style={split.collapsed === "right" ? undefined : leftPaneStyle(split)}
        >
          {split.collapsed === "right" ? <div className="mx-auto max-w-3xl">{text}</div> : text}
        </section>
      )}
      {!split.collapsed && <SplitHandle split={split} leftLabel="spiegazione" rightLabel="illustrazioni" />}
      {split.collapsed === "right" ? (
        <CollapsedStrip split={split} side="right" label="illustrazioni" />
      ) : (
        <section className="min-h-0 min-w-0 flex-1 overflow-y-auto bg-zinc-950/40 p-6">{illustrations}</section>
      )}
    </div>
  );
}
