"use client";

import Link from "next/link";
import clsx from "clsx";
import { RefreshCw, WifiOff } from "lucide-react";
import { useStore } from "@/lib/store";

/** Indicatore compatto per la sidebar. */
export default function AIStatusIndicator() {
  const ai = useStore((s) => s.ai);
  const refresh = useStore((s) => s.refreshAIStatus);
  return (
    <div className="flex items-start gap-2 rounded-lg bg-zinc-900 px-3 py-2">
      <span
        className={clsx(
          "mt-1.5 h-2 w-2 shrink-0 rounded-full",
          !ai.checked ? "bg-zinc-500" : ai.online ? "bg-emerald-400 shadow-[0_0_8px] shadow-emerald-400/60" : "bg-red-500",
        )}
      />
      <div className="min-w-0 flex-1">
        <div className="text-xs font-medium text-zinc-200">{ai.online ? "Motore AI attivo" : ai.checked ? "AI non attiva" : "Verifica AI…"}</div>
        <div className="truncate text-[11px] text-zinc-500" title={ai.message}>
          {ai.message}
        </div>
      </div>
      <button
        onClick={() => void refresh()}
        className="rounded p-1 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
        title="Ricontrolla"
      >
        <RefreshCw className={clsx("h-3.5 w-3.5", ai.checking && "animate-spin")} />
      </button>
    </div>
  );
}

/** Avviso esteso da mostrare nelle viste che richiedono l'AI. */
export function OfflineNotice({ action }: { action: string }) {
  const ai = useStore((s) => s.ai);
  if (ai.online || !ai.checked) return null;
  return (
    <div className="flex items-start gap-3 rounded-lg border border-amber-900/70 bg-amber-950/40 px-4 py-3 text-sm text-amber-200">
      <WifiOff className="mt-0.5 h-4 w-4 shrink-0" />
      <div>
        <strong>Motore AI non attivo</strong> — {action} non è disponibile al momento. Puoi continuare a consultare i
        contenuti già salvati e svolgere gli esamini precaricati.
        <div className="mt-1 text-xs text-amber-300/80">
          {ai.message} ·{" "}
          <Link href="/settings" className="underline">
            Configura il motore AI
          </Link>
        </div>
      </div>
    </div>
  );
}
