"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import clsx from "clsx";
import { Layers, Plus, Sparkles, Trash2 } from "lucide-react";
import { findSubject, useStore } from "@/lib/store";
import { generateFlashcards } from "@/lib/ai/client";
import { clozeCardsFromLesson, dueCards, newCard } from "@/lib/srs";
import { formatDay, todayStr } from "@/lib/dates";
import FlashcardSession from "@/components/FlashcardSession";
import { OfflineNotice } from "@/components/AIStatusIndicator";
import { Badge, Button, Card, ErrorBox } from "@/components/ui";

type Tab = "review" | "create" | "all";

const input = "w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm outline-none focus:border-indigo-500";

export default function FlashcardsPage() {
  const { id } = useParams<{ id: string }>();
  const subject = useStore((s) => findSubject(s.subjects, id));
  const settings = useStore((s) => s.settings);
  const aiOnline = useStore((s) => s.ai.online);
  const addFlashcards = useStore((s) => s.addFlashcards);
  const removeFlashcard = useStore((s) => s.removeFlashcard);
  const [tab, setTab] = useState<Tab>("review");
  const [sessionKey, setSessionKey] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [front, setFront] = useState("");
  const [back, setBack] = useState("");

  if (!subject) return <div className="p-10 text-zinc-400">Materia non trovata.</div>;

  const cards = subject.flashcards ?? [];
  const due = dueCards(cards);
  const lessonsWithContent = subject.blocks.flatMap((b) => b.lessons.filter((l) => l.content));
  const cardsPerLesson = (lessonId: string) => cards.filter((c) => c.source === "lesson" && c.sourceRef === lessonId).length;

  async function createFor(lessonId: string, useAI: boolean) {
    if (!subject) return;
    const lesson = lessonsWithContent.find((l) => l.id === lessonId);
    if (!lesson) return;
    setBusy(lessonId);
    setError(null);
    setNotice(null);
    try {
      const created = useAI ? await generateFlashcards(settings, subject, lesson) : clozeCardsFromLesson(lesson);
      // niente doppioni con il fronte già presente
      const existing = new Set(cards.map((c) => c.front.trim()));
      const fresh = created.filter((c) => !existing.has(c.front.trim()));
      addFlashcards(subject.id, fresh);
      setNotice(fresh.length ? `${fresh.length} schede create per "${lesson.title}".` : "Nessuna scheda nuova (erano già presenti).");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  function addManual() {
    if (!subject || !front.trim() || !back.trim()) return;
    addFlashcards(subject.id, [newCard({ front: front.trim(), back: back.trim(), source: "manual" })]);
    setFront("");
    setBack("");
    setNotice("Scheda aggiunta: la vedrai nel ripasso di oggi.");
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-8">
      <div>
        <Link href={`/subject/${subject.id}`} className="text-xs text-zinc-500 hover:text-zinc-300">
          {subject.name}
        </Link>
        <h1 className="mt-1 flex items-center gap-2 text-2xl font-semibold">
          <Layers className="h-6 w-6 text-indigo-400" /> Flashcard
        </h1>
        <p className="mt-1 text-sm text-zinc-400">
          Ripasso a intervalli: ogni scheda torna quando stai per dimenticarla. {cards.length} schede in totale, {due.length} da ripassare oggi.
          {subject.examDate && " Tutte le schede verranno riproposte prima dell'esame."}
        </p>
      </div>

      <div className="flex gap-1 rounded-lg bg-zinc-900 p-1 text-sm">
        {(
          [
            ["review", `Ripasso (${due.length})`],
            ["create", "Crea schede"],
            ["all", `Tutte (${cards.length})`],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            onClick={() => {
              setTab(value);
              if (value === "review") setSessionKey((k) => k + 1);
            }}
            className={clsx("flex-1 rounded-md px-3 py-1.5", tab === value ? "bg-zinc-700 text-zinc-50" : "text-zinc-400 hover:text-zinc-200")}
          >
            {label}
          </button>
        ))}
      </div>

      {error && <ErrorBox>{error}</ErrorBox>}
      {notice && <p className="text-sm text-emerald-300">{notice}</p>}

      {tab === "review" &&
        (cards.length === 0 ? (
          <Card className="text-center text-sm text-zinc-400">
            Non hai ancora schede. Creale dalle lezioni nella scheda <strong>Crea schede</strong>: si aggiungono da sole anche dagli errori negli
            esamini.
          </Card>
        ) : (
          <FlashcardSession key={sessionKey} subjects={[subject]} />
        ))}

      {tab === "create" && (
        <div className="space-y-4">
          <OfflineNotice action="la creazione delle schede con l'AI" />
          <Card className="space-y-2">
            <h2 className="font-semibold">Dalle lezioni</h2>
            <p className="text-sm text-zinc-400">
              Con l&apos;AI: 6-12 domande mirate per lezione. Senza AI: schede &quot;a completamento&quot; dai punti chiave.
            </p>
            {lessonsWithContent.length === 0 && <p className="text-sm text-zinc-500">Genera prima qualche lezione.</p>}
            <ul className="divide-y divide-zinc-800">
              {lessonsWithContent.map((l) => (
                <li key={l.id} className="flex items-center gap-2 py-2 text-sm">
                  <span className="flex-1">{l.title}</span>
                  {cardsPerLesson(l.id) > 0 && <Badge>{cardsPerLesson(l.id)} schede</Badge>}
                  <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => createFor(l.id, false)} title="Dai punti chiave, senza AI">
                    Completamento
                  </Button>
                  <Button size="sm" disabled={!aiOnline || !!busy} loading={busy === l.id} onClick={() => createFor(l.id, true)}>
                    <Sparkles className="h-3.5 w-3.5" /> Con AI
                  </Button>
                </li>
              ))}
            </ul>
          </Card>
          <Card className="space-y-2">
            <h2 className="font-semibold">Scheda manuale</h2>
            <input className={input} placeholder="Fronte: la domanda" value={front} onChange={(e) => setFront(e.target.value)} />
            <textarea className={input} rows={3} placeholder="Retro: la risposta" value={back} onChange={(e) => setBack(e.target.value)} />
            <Button size="sm" disabled={!front.trim() || !back.trim()} onClick={addManual}>
              <Plus className="h-3.5 w-3.5" /> Aggiungi
            </Button>
          </Card>
        </div>
      )}

      {tab === "all" && (
        <Card className="p-0">
          {cards.length === 0 ? (
            <p className="p-5 text-sm text-zinc-500">Nessuna scheda.</p>
          ) : (
            <ul className="divide-y divide-zinc-800">
              {[...cards]
                .sort((a, b) => a.due.localeCompare(b.due))
                .map((c) => (
                  <li key={c.id} className="flex items-start gap-3 px-4 py-3 text-sm">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-zinc-200">{c.front}</div>
                      <div className="truncate text-xs text-zinc-500">{c.back.split("\n")[0]}</div>
                    </div>
                    <span className={clsx("shrink-0 text-xs", c.due <= todayStr() ? "text-amber-300" : "text-zinc-500")}>
                      {c.due <= todayStr() ? "da ripassare" : formatDay(c.due)}
                    </span>
                    <button
                      className="shrink-0 text-zinc-600 hover:text-red-400"
                      title="Elimina"
                      onClick={() => confirm("Eliminare la scheda?") && removeFlashcard(subject.id, c.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                ))}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}
