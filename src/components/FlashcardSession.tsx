"use client";

import { useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import { CheckCircle2, Eye, RotateCcw } from "lucide-react";
import { useStore } from "@/lib/store";
import { formatInterval, GRADE_LABEL, nextInterval, reviewCard, type Grade } from "@/lib/srs";
import { todayStr } from "@/lib/dates";
import type { Flashcard, Subject } from "@/lib/types";

/** Un mazzo di schede: una materia o un percorso di ripasso linguaggio. */
export type Deck = Pick<Subject, "id" | "name" | "examDate" | "flashcards">;
import Markdown from "./Markdown";
import { Badge, Button, Card } from "./ui";

interface Item {
  subjectId: string;
  subjectName: string;
  examDate?: string;
  card: Flashcard;
}

const GRADE_STYLE: Record<Grade, string> = {
  0: "bg-red-600/90 hover:bg-red-500",
  1: "bg-amber-600/90 hover:bg-amber-500",
  2: "bg-emerald-600 hover:bg-emerald-500",
  3: "bg-sky-600 hover:bg-sky-500",
};

const SOURCE_LABEL = { lesson: "lezione", "quiz-error": "errore d'esamino", manual: "manuale" } as const;

/**
 * Sessione di ripasso: mostra il fronte, poi il retro, e chiede quanto è stato
 * facile ricordare. Le schede sbagliate ("Di nuovo") tornano in fondo alla coda
 * finché non le ricordi.
 */
export default function FlashcardSession({ subjects, showSubject = false }: { subjects: Deck[]; showSubject?: boolean }) {
  const updateFlashcard = useStore((s) => s.updateFlashcard);
  const today = useMemo(() => todayStr(), []);

  // La coda si costruisce una volta all'avvio della sessione
  const [queue, setQueue] = useState<Item[]>(() =>
    subjects
      .flatMap((s) =>
        (s.flashcards ?? [])
          .filter((c) => c.due <= today)
          .map((card) => ({ subjectId: s.id, subjectName: s.name, examDate: s.examDate, card })),
      )
      .sort((a, b) => a.card.due.localeCompare(b.card.due)),
  );
  const [revealed, setRevealed] = useState(false);
  const [stats, setStats] = useState({ reviewed: 0, again: 0 });

  const current = queue[0];

  function grade(g: Grade) {
    if (!current) return;
    const updated = reviewCard(current.card, g, { today, examDate: current.examDate });
    updateFlashcard(current.subjectId, updated);
    setStats((s) => ({ reviewed: s.reviewed + 1, again: s.again + (g === 0 ? 1 : 0) }));
    setRevealed(false);
    setQueue((q) => {
      const rest = q.slice(1);
      // "Di nuovo": la scheda si ripresenta in questa sessione
      return g === 0 ? [...rest, { ...current, card: updated }] : rest;
    });
  }

  // Tastiera: spazio = mostra, 1-4 = voto
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT" || (e.target as HTMLElement)?.tagName === "TEXTAREA") return;
      if (!revealed && (e.key === " " || e.key === "Enter")) {
        e.preventDefault();
        setRevealed(true);
      } else if (revealed && ["1", "2", "3", "4"].includes(e.key)) {
        grade((Number(e.key) - 1) as Grade);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!current) {
    return (
      <Card className="space-y-2 text-center">
        <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-400" />
        <div className="text-lg font-semibold">{stats.reviewed ? "Ripasso completato!" : "Nessuna scheda da ripassare oggi"}</div>
        <p className="text-sm text-zinc-400">
          {stats.reviewed
            ? `Hai ripassato ${stats.reviewed} schede (${stats.again} da rivedere). Le prossime arriveranno nei giorni giusti.`
            : "Le schede tornano quando stai per dimenticarle: torna domani."}
        </p>
      </Card>
    );
  }

  const { card } = current;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-sm text-zinc-400">
        <span>
          {queue.length} {queue.length === 1 ? "scheda" : "schede"} rimaste · {stats.reviewed} ripassate
        </span>
        <span className="flex gap-2">
          {showSubject && <Badge tone="indigo">{current.subjectName}</Badge>}
          <Badge>{SOURCE_LABEL[card.source]}</Badge>
          {card.lapses > 0 && <Badge tone="red">sbagliata {card.lapses}×</Badge>}
        </span>
      </div>

      <Card className="min-h-56 space-y-4">
        {card.lessonTitle && <div className="text-xs uppercase tracking-wider text-zinc-500">{card.lessonTitle}</div>}
        <div className="whitespace-pre-wrap text-lg text-zinc-100">{card.front}</div>
        {card.code && <pre className="overflow-x-auto rounded-lg border border-zinc-800 bg-zinc-950 p-3 font-mono text-sm">{card.code}</pre>}
        {revealed && (
          <div className="border-t border-zinc-800 pt-4">
            <Markdown>{card.back}</Markdown>
          </div>
        )}
      </Card>

      {!revealed ? (
        <div className="text-center">
          <Button onClick={() => setRevealed(true)}>
            <Eye className="h-4 w-4" /> Mostra la risposta <span className="text-xs opacity-70">(spazio)</span>
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          {([0, 1, 2, 3] as Grade[]).map((g) => (
            <button
              key={g}
              onClick={() => grade(g)}
              className={clsx("rounded-lg px-3 py-2.5 text-sm font-medium text-white transition-colors", GRADE_STYLE[g])}
            >
              {g === 0 && <RotateCcw className="mr-1 inline h-3.5 w-3.5" />}
              {GRADE_LABEL[g]}
              <span className="block text-xs font-normal opacity-80">
                {g === 0 ? "rivedila ora" : formatInterval(nextInterval(card, g))} · {g + 1}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
