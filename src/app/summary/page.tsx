"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import clsx from "clsx";
import { Check, Copy, Download, NotebookPen, PenLine, Printer } from "lucide-react";
import { useStore } from "@/lib/store";
import { SUMMARY_FILE_NAME, SUMMARY_PASS_SCORE, buildSummary, summaryMarkdown } from "@/lib/summary";
import { Button, Card } from "@/components/ui";

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("it-IT", { day: "numeric", month: "short", year: "numeric" });

/**
 * "Riassunto a parole mie": un unico documento con, per ogni lezione,
 * il testo scritto in "Spiegalo tu" che ha superato la revisione dell'AI.
 */
export default function SummaryPage() {
  const subjects = useStore((s) => s.subjects);
  const [filter, setFilter] = useState<string | null>(null);
  const [showMissing, setShowMissing] = useState(false);
  const [copied, setCopied] = useState(false);

  const data = useMemo(() => buildSummary(subjects), [subjects]);
  const visible = data.filter((s) => (filter ? s.id === filter : s.done > 0 || showMissing));
  const totalDone = data.reduce((n, s) => n + s.done, 0);
  const totalLessons = data.reduce((n, s) => n + s.total, 0);
  const markdown = () => summaryMarkdown(subjects, { subjectId: filter ?? undefined });

  async function copy() {
    await navigator.clipboard.writeText(markdown());
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  function download() {
    const name = filter ? `riassunto-${(data.find((s) => s.id === filter)?.name ?? "materia").replace(/[^\w\-àèéìòù ]+/gi, "").trim().replace(/\s+/g, "-").toLowerCase()}.md` : SUMMARY_FILE_NAME;
    const url = URL.createObjectURL(new Blob([markdown()], { type: "text/markdown;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: name });
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-8 print:max-w-none print:p-0">
      <header className="space-y-3 print:hidden">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-semibold">
              <NotebookPen className="h-6 w-6 text-indigo-400" /> Riassunto a parole mie
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-zinc-400">
              Ogni lezione spiegata in <b>Spiegalo tu</b> che supera la revisione dell&apos;AI (almeno {SUMMARY_PASS_SCORE}%) finisce
              qui: il titolo è l&apos;argomento, il testo è il tuo. Se la riscrivi e la superi di nuovo, vale l&apos;ultima versione.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={() => void copy()} disabled={totalDone === 0}>
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copied ? "Copiato" : "Copia"}
            </Button>
            <Button size="sm" variant="secondary" onClick={download} disabled={totalDone === 0}>
              <Download className="h-4 w-4" /> Scarica .md
            </Button>
            <Button size="sm" variant="secondary" onClick={() => window.print()} disabled={totalDone === 0}>
              <Printer className="h-4 w-4" /> Stampa / PDF
            </Button>
          </div>
        </div>
        <p className="text-xs text-zinc-500">
          {totalDone}/{totalLessons} lezioni scritte da te · il file <code className="text-zinc-400">data/{SUMMARY_FILE_NAME}</code> nella
          cartella dell&apos;app si aggiorna da solo a ogni salvataggio.
        </p>

        <div className="flex flex-wrap items-center gap-1.5">
          {[{ id: null as string | null, name: "Tutte le materie" }, ...data.map((s) => ({ id: s.id as string | null, name: s.name }))].map((s) => (
            <button
              key={s.id ?? "all"}
              onClick={() => setFilter(s.id)}
              className={clsx(
                "rounded-full px-3 py-1 text-xs",
                filter === s.id ? "bg-indigo-600 text-white" : "bg-zinc-900 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100",
              )}
            >
              {s.name}
              {s.id && <span className="ml-1 opacity-70">{data.find((d) => d.id === s.id)?.done}</span>}
            </button>
          ))}
          <label className="ml-auto flex cursor-pointer items-center gap-2 text-xs text-zinc-400">
            <input type="checkbox" checked={showMissing} onChange={(e) => setShowMissing(e.target.checked)} className="accent-indigo-500" />
            mostra le lezioni che mancano
          </label>
        </div>
      </header>

      {totalDone === 0 && !showMissing && !filter ? (
        <Card className="space-y-3 text-center print:hidden">
          <PenLine className="mx-auto h-8 w-8 text-indigo-400" />
          <h2 className="font-semibold">Il tuo riassunto è ancora vuoto</h2>
          <p className="text-sm text-zinc-400">
            Apri una lezione, premi <b>Spiegalo tu</b> e scrivi quello che hai capito. Quando la revisione dell&apos;AI arriva ad almeno{" "}
            {SUMMARY_PASS_SCORE}%, il testo compare qui.
          </p>
          <div>
            <Button size="sm" variant="secondary" onClick={() => setShowMissing(true)}>
              Mostra le lezioni da scrivere
            </Button>
          </div>
        </Card>
      ) : (
        <article className="space-y-10 print:space-y-6 print:text-black">
          <h1 className="hidden text-2xl font-bold print:block">Riassunto a parole mie</h1>
          {visible.map((s) => (
            <section key={s.id} className="space-y-6">
              <div className="flex items-baseline justify-between gap-3 border-b border-zinc-800 pb-2 print:border-zinc-400">
                <h2 className="text-xl font-semibold text-zinc-50 print:text-black">{s.name}</h2>
                <span className="shrink-0 text-xs tabular-nums text-zinc-500 print:hidden">
                  {s.done}/{s.total} lezioni
                </span>
              </div>
              {s.blocks.map((b) => {
                const entries = b.entries.filter((e) => e.attempt || showMissing);
                if (!entries.length) return null;
                return (
                  <div key={b.id} className="space-y-5">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 print:text-zinc-700">{b.title}</h3>
                    {entries.map((e) =>
                      e.attempt ? (
                        <div key={e.lessonId} className="group break-inside-avoid-page">
                          <div className="flex items-baseline justify-between gap-3">
                            <h4 className="text-lg font-semibold text-zinc-100 print:text-black">{e.title}</h4>
                            <span className="flex shrink-0 items-center gap-3 text-xs text-zinc-500 print:hidden">
                              <span className="tabular-nums text-emerald-400">{e.attempt.result.score}%</span>
                              <span>{fmtDate(e.attempt.date)}</span>
                              <Link
                                href={`/subject/${s.id}/lesson/${e.lessonId}?spiegalo=1`}
                                className="opacity-0 transition-opacity hover:text-zinc-200 group-hover:opacity-100"
                              >
                                Riscrivi
                              </Link>
                            </span>
                          </div>
                          <p className="mt-1.5 whitespace-pre-wrap leading-relaxed text-zinc-300 print:text-black">{e.attempt.text}</p>
                        </div>
                      ) : (
                        <div
                          key={e.lessonId}
                          className="flex items-center justify-between gap-3 rounded-lg border border-dashed border-zinc-800 px-4 py-2.5 text-sm print:hidden"
                        >
                          <span className="text-zinc-500">{e.title}</span>
                          <Link
                            href={`/subject/${s.id}/lesson/${e.lessonId}?spiegalo=1`}
                            className="flex items-center gap-1 text-xs text-indigo-300 hover:underline"
                          >
                            <PenLine className="h-3.5 w-3.5" /> Spiegalo tu
                          </Link>
                        </div>
                      ),
                    )}
                  </div>
                );
              })}
              {s.done === 0 && !showMissing && <p className="text-sm text-zinc-500">Nessun testo approvato per questa materia.</p>}
            </section>
          ))}
        </article>
      )}
    </div>
  );
}
