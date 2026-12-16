"use client";

import { ChevronRight, Telescope } from "lucide-react";
import Markdown from "./Markdown";

/** "Oltre il programma": approfondimenti facoltativi, chiusi finché non li apri. */
export default function BeyondBox({ markdown }: { markdown?: string }) {
  if (!markdown?.trim()) return null;
  return (
    <details className="group mt-6 rounded-xl border border-sky-900/50 bg-sky-950/20">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-medium text-sky-300 [&::-webkit-details-marker]:hidden">
        <ChevronRight className="h-4 w-4 transition-transform group-open:rotate-90" />
        <Telescope className="h-4 w-4" /> Oltre il programma
        <span className="text-xs font-normal text-zinc-500">facoltativo, non richiesto all&apos;esame</span>
      </summary>
      <div className="px-4 pb-4">
        <Markdown>{markdown}</Markdown>
      </div>
    </details>
  );
}
