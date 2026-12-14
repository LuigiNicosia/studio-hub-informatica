import type { Lesson, RecallAttempt, Subject } from "./types";

/**
 * "Riassunto a parole mie": raccoglie, lezione per lezione, il testo scritto
 * dallo studente in "Spiegalo tu" che ha superato la revisione dell'AI.
 * Stesso codice per la pagina dell'app e per il file .md scritto su disco.
 */

/** Punteggio minimo perché un testo entri nel riassunto. */
export const SUMMARY_PASS_SCORE = 70;

/** Nome del file aggiornato automaticamente nella cartella data/. */
export const SUMMARY_FILE_NAME = "riassunto-a-parole-mie.md";

/** Solo le valutazioni dell'AI contano: la stima offline non è una revisione. */
export function passedRecall(a: RecallAttempt): boolean {
  return a.result.gradedBy === "ai" && a.result.score >= SUMMARY_PASS_SCORE;
}

/** Il testo che rappresenta la lezione: l'ultimo che ha superato la revisione. */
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

/** Markdown del riassunto: # materia, ## blocco, ### lezione, poi il testo dello studente. */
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
