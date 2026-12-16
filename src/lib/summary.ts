import type { Lesson, RecallAttempt, Subject } from "./types";

export const SUMMARY_PASS_SCORE = 70;

export const SUMMARY_FILE_NAME = "riassunto-a-parole-mie.md";

export function passedRecall(a: RecallAttempt): boolean {
  return a.result.gradedBy === "ai" && a.result.score >= SUMMARY_PASS_SCORE;
}

export function summaryAttempt(lesson: Lesson): RecallAttempt | undefined {
  const ok = (lesson.recalls ?? []).filter(passedRecall);
  return ok[ok.length - 1];
}

export interface SummaryEntry {
  lessonId: string;
  title: string;
  attempt?: RecallAttempt;
}
export interface SummaryBlock {
  id: string;
  title: string;
  entries: SummaryEntry[];
}
export interface SummarySubject {
  id: string;
  name: string;
  blocks: SummaryBlock[];
  done: number;
  total: number;
}

export function buildSummary(subjects: Subject[]): SummarySubject[] {
  return subjects.map((s) => {
    const blocks = s.blocks.map((b) => ({
      id: b.id,
      title: b.title,
      entries: b.lessons.map((l) => ({ lessonId: l.id, title: l.title, attempt: summaryAttempt(l) })),
    }));
    const all = blocks.flatMap((b) => b.entries);
    return { id: s.id, name: s.name, blocks, done: all.filter((e) => e.attempt).length, total: all.length };
  });
}

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" });

export function summaryMarkdown(subjects: Subject[], opts: { subjectId?: string; now?: Date } = {}): string {
  const data = buildSummary(subjects).filter((s) => (opts.subjectId ? s.id === opts.subjectId : s.done > 0));
  const out: string[] = [
    "# Riassunto a parole mie",
    "",
    `_Testi scritti da me in "Spiegalo tu" e approvati dalla revisione AI (punteggio ≥ ${SUMMARY_PASS_SCORE}). Aggiornato il ${fmtDate((opts.now ?? new Date()).toISOString())}._`,
    "",
  ];
  if (!data.some((s) => s.done > 0)) {
    out.push("Ancora nessun testo approvato: usa \"Spiegalo tu\" in una lezione e supera la revisione.", "");
    return out.join("\n");
  }
  for (const s of data) {
    if (s.done === 0) continue;
    out.push(`## ${s.name}`, "");
    for (const b of s.blocks) {
      const entries = b.entries.filter((e) => e.attempt);
      if (!entries.length) continue;
      out.push(`### ${b.title}`, "");
      for (const e of entries) {
        out.push(`#### ${e.title}`, "", e.attempt!.text.trim(), "");
      }
    }
  }
  return out.join("\n");
}
