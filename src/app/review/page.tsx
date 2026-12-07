"use client";

import { Layers } from "lucide-react";
import { useStore } from "@/lib/store";
import { languageLabel } from "@/lib/languages";
import FlashcardSession, { type Deck } from "@/components/FlashcardSession";

/** Ripasso di oggi: le flashcard scadute di tutte le materie in un'unica sessione. */
export default function ReviewPage() {
  const subjects = useStore((s) => s.subjects);
  const languages = useStore((s) => s.languages);
  const decks: Deck[] = [
    ...subjects,
    ...languages.map((t) => ({ id: t.id, name: languageLabel(t.language), flashcards: t.flashcards })),
  ];

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-8">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-semibold">
          <Layers className="h-6 w-6 text-indigo-400" /> Ripasso di oggi
        </h1>
        <p className="mt-1 text-sm text-zinc-400">
          Le flashcard da ripassare di tutte le materie e dei linguaggi. Spazio per girare la scheda, 1-4 per il voto.
        </p>
      </div>
      {/* la coda si costruisce una volta all'apertura (dentro FlashcardSession) */}
      <FlashcardSession subjects={decks} showSubject />
    </div>
  );
}
