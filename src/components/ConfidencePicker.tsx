"use client";

import clsx from "clsx";
import { CONFIDENCE_LABEL } from "@/lib/confidence";
import type { Confidence } from "@/lib/types";

const ACTIVE: Record<Confidence, string> = {
  1: "border-zinc-500 bg-zinc-800 text-zinc-100",
  2: "border-amber-600 bg-amber-500/15 text-amber-300",
  3: "border-emerald-600 bg-emerald-500/15 text-emerald-300",
};

/** "Quanto sei sicuro?": da scegliere sotto ogni domanda prima di consegnare. */
export default function ConfidencePicker({ value, onChange }: { value?: Confidence; onChange: (c: Confidence) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-zinc-800/70 pt-3 text-xs" role="group" aria-label="Quanto sei sicuro?">
      <span className={value ? "text-zinc-500" : "text-amber-300"}>Quanto sei sicuro?</span>
      {([1, 2, 3] as const).map((c) => (
        <button
          key={c}
          type="button"
          aria-pressed={value === c}
          onClick={() => onChange(c)}
          className={clsx("rounded-lg border px-2.5 py-1", value === c ? ACTIVE[c] : "border-zinc-800 text-zinc-400 hover:border-zinc-600")}
        >
          {CONFIDENCE_LABEL[c]}
        </button>
      ))}
    </div>
  );
}
