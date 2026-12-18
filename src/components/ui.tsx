"use client";

import clsx from "clsx";
import { Loader2 } from "lucide-react";
import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "success";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-indigo-600 hover:bg-indigo-500 text-white disabled:bg-indigo-900 disabled:text-indigo-300",
  secondary: "bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border border-zinc-700 disabled:opacity-50",
  ghost: "hover:bg-zinc-800 text-zinc-300 disabled:opacity-40",
  danger: "bg-red-600/90 hover:bg-red-500 text-white disabled:opacity-50",
  success: "bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-50",
};

export function Button({
  variant = "primary",
  loading = false,
  size = "md",
  className,
  children,
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  loading?: boolean;
  size?: "sm" | "md";
}) {
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      className={clsx(
        "inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors disabled:cursor-not-allowed",
        size === "sm" ? "px-2.5 py-1.5 text-xs" : "px-4 py-2 text-sm",
        VARIANTS[variant],
        className,
      )}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}

export function InlineCode({ text }: { text: string }) {
  return text.split(/`([^`\n]+)`/).map((part, i) =>
    i % 2 ? (
      <code key={i} className="rounded bg-zinc-800 px-1 py-0.5 font-mono text-[0.9em] text-zinc-100">
        {part}
      </code>
    ) : (
      part
    ),
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={clsx("rounded-xl border border-zinc-800 bg-zinc-900/60 p-5", className)}>{children}</div>;
}

export function Badge({ tone = "zinc", children }: { tone?: "zinc" | "red" | "amber" | "green" | "indigo" | "sky"; children: ReactNode }) {
  const tones = {
    zinc: "bg-zinc-800 text-zinc-300",
    red: "bg-red-500/15 text-red-300",
    amber: "bg-amber-500/15 text-amber-300",
    green: "bg-emerald-500/15 text-emerald-300",
    indigo: "bg-indigo-500/15 text-indigo-300",
    sky: "bg-sky-500/15 text-sky-300",
  };
  return <span className={clsx("inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium", tones[tone])}>{children}</span>;
}

export function ProgressBar({ percent, className, size = "md" }: { percent: number; className?: string; size?: "sm" | "md" }) {
  const color = percent >= 100 ? "bg-emerald-500" : percent >= 50 ? "bg-indigo-500" : "bg-indigo-400";
  return (
    <div className={clsx("w-full overflow-hidden rounded-full bg-zinc-800", size === "sm" ? "h-1.5" : "h-2.5", className)}>
      <div className={clsx("h-full rounded-full transition-all duration-500", color)} style={{ width: `${Math.min(100, Math.max(0, percent))}%` }} />
    </div>
  );
}

export function ErrorBox({ children }: { children: ReactNode }) {
  return <div className="rounded-lg border border-red-900 bg-red-950/50 px-4 py-3 text-sm text-red-200">{children}</div>;
}

export function PriorityBadge({ priority }: { priority: "high" | "medium" | "low" }) {
  const map = { high: ["red", "Alta"], medium: ["amber", "Media"], low: ["zinc", "Bassa"] } as const;
  const [tone, label] = map[priority];
  return <Badge tone={tone}>Priorità {label}</Badge>;
}
