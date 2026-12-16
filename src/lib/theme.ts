"use client";

import { create } from "zustand";
import { THEME_KEY as KEY } from "./themeScript";

export type ThemeChoice = "dark" | "light" | "system";
export type ResolvedTheme = "dark" | "light";

function readChoice(): ThemeChoice {
  if (typeof window === "undefined") return "dark";
  const c = localStorage.getItem(KEY);
  return c === "light" || c === "system" ? c : "dark";
}

function resolve(choice: ThemeChoice): ResolvedTheme {
  if (choice !== "system") return choice;
  return typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

function apply(resolved: ResolvedTheme) {
  if (typeof document !== "undefined") document.documentElement.dataset.theme = resolved;
}

interface ThemeState {
  choice: ThemeChoice;
  resolved: ResolvedTheme;
  setChoice: (c: ThemeChoice) => void;
  init: () => () => void;
}

export const useTheme = create<ThemeState>()((set, get) => ({
  choice: "dark",
  resolved: "dark",

  setChoice(choice) {
    localStorage.setItem(KEY, choice);
    const resolved = resolve(choice);
    apply(resolved);
    set({ choice, resolved });
  },

  init() {
    const choice = readChoice();
    const resolved = resolve(choice);
    apply(resolved);
    set({ choice, resolved });
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const onChange = () => {
      if (get().choice !== "system") return;
      const r = resolve("system");
      apply(r);
      set({ resolved: r });
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  },
}));
