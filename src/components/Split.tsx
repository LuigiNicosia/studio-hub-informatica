"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { ChevronsLeft, ChevronsRight, PanelLeftOpen, PanelRightOpen } from "lucide-react";

/**
 * Due pannelli affiancati con divisore trascinabile.
 * - trascina il divisore per dare più spazio a un lato (doppio clic = torna alla divisione iniziale);
 * - i pulsanti sul divisore chiudono un lato; la striscia che resta lo riapre;
 * - frecce ←/→ sul divisore selezionato per spostarlo da tastiera;
 * - larghezza e lato chiuso vengono ricordati per ogni tipo di vista (storageKey).
 */

export type Collapsed = "left" | "right" | null;

const MIN = 0.2;
const MAX = 0.8;
const clamp = (r: number) => Math.min(MAX, Math.max(MIN, r));

export function useSplit(storageKey: string, defaultRatio: number) {
  const key = `studio-hub:split:${storageKey}`;
  const [ratio, setRatioState] = useState(defaultRatio);
  const [collapsed, setCollapsedState] = useState<Collapsed>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Letto dopo il montaggio: evita differenze tra render del server e del browser.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? "null") as { ratio?: number; collapsed?: Collapsed } | null;
      if (saved && typeof saved.ratio === "number") setRatioState(clamp(saved.ratio));
      if (saved && (saved.collapsed === "left" || saved.collapsed === "right")) setCollapsedState(saved.collapsed);
    } catch {
      /* preferenza illeggibile: si usano i valori iniziali */
    }
  }, [key]);

  const persist = useCallback(
    (r: number, c: Collapsed) => {
      try {
        localStorage.setItem(key, JSON.stringify({ ratio: r, collapsed: c }));
      } catch {
        /* spazio pieno o storage bloccato: pazienza */
      }
    },
    [key],
  );

  const latest = useRef({ ratio, collapsed });
  latest.current = { ratio, collapsed };

  const setRatio = useCallback(
    (r: number) => {
      const v = clamp(r);
      setRatioState(v);
      persist(v, latest.current.collapsed);
    },
    [persist],
  );
  const setCollapsed = useCallback(
    (c: Collapsed) => {
      setCollapsedState(c);
      persist(latest.current.ratio, c);
    },
    [persist],
  );
  const reset = useCallback(() => {
    setRatioState(defaultRatio);
    setCollapsedState(null);
    persist(defaultRatio, null);
  }, [defaultRatio, persist]);

  return { ratio, setRatio, collapsed, setCollapsed, reset, containerRef };
}

export type SplitState = ReturnType<typeof useSplit>;

/** Stile da dare al pannello sinistro (il destro usa flex-1). */
export function leftPaneStyle(split: SplitState): React.CSSProperties {
  return { width: `${split.ratio * 100}%` };
}

/** Divisore trascinabile da mettere tra i due pannelli (dentro split.containerRef). */
export function SplitHandle({
  split,
  leftLabel,
  rightLabel,
  onCollapseLeft,
  allowCollapseRight = true,
  hideButtons = false,
}: {
  split: SplitState;
  leftLabel: string;
  rightLabel: string;
  /** Se il pannello sinistro ha già un suo modo di chiudersi, lo si usa al posto di split.setCollapsed. */
  onCollapseLeft?: () => void;
  allowCollapseRight?: boolean;
  /** Solo trascinamento, senza i pulsanti per chiudere un lato. */
  hideButtons?: boolean;
}) {
  const [dragging, setDragging] = useState(false);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button")) return;
    const box = split.containerRef.current?.getBoundingClientRect();
    if (!box) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    const prev = { cursor: document.body.style.cursor, select: document.body.style.userSelect };
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    const move = (ev: PointerEvent) => split.setRatio((ev.clientX - box.left) / box.width);
    const up = () => {
      setDragging(false);
      document.body.style.cursor = prev.cursor;
      document.body.style.userSelect = prev.select;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      split.setRatio(split.ratio + (e.key === "ArrowLeft" ? -0.05 : 0.05));
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      split.setRatio(e.key === "Home" ? MIN : MAX);
    }
  };

  const btn =
    "flex h-6 w-6 items-center justify-center rounded-md border border-zinc-700 bg-zinc-900 text-zinc-400 shadow hover:border-indigo-500 hover:text-zinc-100";

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={`Divisore tra ${leftLabel} e ${rightLabel}`}
      aria-valuenow={Math.round(split.ratio * 100)}
      aria-valuemin={MIN * 100}
      aria-valuemax={MAX * 100}
      tabIndex={0}
      title="Trascina per ridimensionare · doppio clic per tornare a metà"
      onPointerDown={onPointerDown}
      onDoubleClick={split.reset}
      onKeyDown={onKeyDown}
      className="group relative z-10 w-0 shrink-0 cursor-col-resize outline-none"
    >
      {/* area di presa più larga della linea visibile */}
      <div className="absolute inset-y-0 -left-1.5 -right-1.5" />
      <div
        className={clsx(
          "absolute inset-y-0 -left-px w-0.5 transition-colors",
          dragging ? "bg-indigo-500" : "bg-zinc-800 group-hover:bg-indigo-500/70 group-focus-visible:bg-indigo-500",
        )}
      />
      <div
        hidden={hideButtons}
        className={clsx(
          "absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col gap-1 transition-opacity",
          dragging ? "opacity-0" : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100",
        )}
      >
        <button
          className={btn}
          onClick={() => (onCollapseLeft ? onCollapseLeft() : split.setCollapsed("left"))}
          title={`Nascondi ${leftLabel}: ${rightLabel} a tutto schermo`}
        >
          <ChevronsLeft className="h-3.5 w-3.5" />
        </button>
        {allowCollapseRight && (
          <button className={btn} onClick={() => split.setCollapsed("right")} title={`Nascondi ${rightLabel}: ${leftLabel} a tutto schermo`}>
            <ChevronsRight className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}

/** Striscia verticale al posto del pannello chiuso: un clic lo riapre. */
export function CollapsedStrip({ split, side, label }: { split: SplitState; side: "left" | "right"; label: string }) {
  const Icon = side === "left" ? PanelLeftOpen : PanelRightOpen;
  return (
    <button
      onClick={() => split.setCollapsed(null)}
      title={`Mostra ${label}`}
      className={clsx(
        "flex w-10 shrink-0 flex-col items-center gap-2 border-zinc-800 bg-zinc-950 pt-4 text-zinc-500 hover:bg-zinc-900 hover:text-zinc-200",
        side === "left" ? "border-r" : "border-l",
      )}
    >
      <Icon className="h-4 w-4" />
      <span className="text-xs [writing-mode:vertical-rl]">Mostra {label}</span>
    </button>
  );
}

/** true se la finestra è almeno larga quanto la query (per affiancare i pannelli solo su schermi larghi). */
export function useMediaQuery(query: string) {
  const [match, setMatch] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(query);
    setMatch(mq.matches);
    const on = () => setMatch(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [query]);
  return match;
}
