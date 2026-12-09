"use client";

import { useLinkStatus } from "next/link";
import { Loader2 } from "lucide-react";
import clsx from "clsx";

/**
 * Da mettere dentro un <Link>: mostra una rotellina mentre la navigazione è in corso,
 * così un clic "lento" si vede subito e non viene ripetuto.
 * Ha sempre la stessa dimensione (cambia solo l'opacità) per non spostare il layout.
 */
export default function LinkPending({ className }: { className?: string }) {
  const { pending } = useLinkStatus();
  return (
    <Loader2
      aria-hidden
      className={clsx("h-3.5 w-3.5 shrink-0 animate-spin text-indigo-400 transition-opacity", pending ? "opacity-100" : "opacity-0", className)}
    />
  );
}
