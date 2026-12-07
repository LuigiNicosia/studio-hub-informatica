"use client";

import clsx from "clsx";
import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme, type ThemeChoice } from "@/lib/theme";

const OPTIONS: { value: ThemeChoice; label: string; Icon: typeof Sun }[] = [
  { value: "dark", label: "Scuro", Icon: Moon },
  { value: "light", label: "Chiaro", Icon: Sun },
  { value: "system", label: "Sistema", Icon: Monitor },
];

/** Selettore del tema: scuro, chiaro o come il sistema operativo. */
export default function ThemeToggle({ withLabels = false }: { withLabels?: boolean }) {
  const choice = useTheme((s) => s.choice);
  const setChoice = useTheme((s) => s.setChoice);
  return (
    <div className="flex gap-0.5 rounded-lg bg-zinc-900 p-0.5" role="radiogroup" aria-label="Tema">
      {OPTIONS.map(({ value, label, Icon }) => (
        <button
          key={value}
          role="radio"
          aria-checked={choice === value}
          title={`Tema ${label.toLowerCase()}`}
          onClick={() => setChoice(value)}
          className={clsx(
            "flex items-center gap-1.5 rounded-md px-2 py-1 text-xs transition-colors",
            choice === value ? "bg-zinc-700 text-zinc-50" : "text-zinc-500 hover:text-zinc-200",
          )}
        >
          <Icon className="h-3.5 w-3.5" />
          {withLabels && label}
        </button>
      ))}
    </div>
  );
}
