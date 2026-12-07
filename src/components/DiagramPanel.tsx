"use client";

import { useState } from "react";
import { Code, Lightbulb, Shuffle, Sparkles, Trash2, Wand2 } from "lucide-react";
import { useStore } from "@/lib/store";
import { generateDiagramVariant, repairDiagram } from "@/lib/ai/client";
import type { Diagram, Lesson, StudyMode } from "@/lib/types";
import MermaidDiagram from "./MermaidDiagram";
import { Badge, Button, Card, ErrorBox } from "./ui";

const VARIANT_LABEL: Record<Diagram["variant"], string> = {
  standard: "Diagramma",
  simplified: "Versione semplificata",
  alternative: "Prospettiva alternativa",
  custom: "Su tua richiesta",
};

export default function DiagramPanel({
  subjectId,
  mode,
  lesson,
  compact = false,
}: {
  subjectId: string;
  mode: StudyMode;
  lesson: Lesson;
  compact?: boolean;
}) {
  const settings = useStore((s) => s.settings);
  const aiOnline = useStore((s) => s.ai.online);
  const updateLesson = useStore((s) => s.updateLesson);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [renderErrors, setRenderErrors] = useState<Record<string, string | null>>({});
  const [showSource, setShowSource] = useState<Record<string, boolean>>({});
  const [question, setQuestion] = useState("");

  const diagrams = lesson.content?.diagrams ?? [];

  const setDiagrams = (fn: (d: Diagram[]) => Diagram[]) =>
    updateLesson(subjectId, lesson.id, (l) => (l.content ? { ...l, content: { ...l.content, diagrams: fn(l.content.diagrams) } } : l));

  async function run(key: string, task: () => Promise<void>) {
    setBusy(key);
    setError(null);
    try {
      await task();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const addVariant = (base: Diagram | null, variant: "simplified" | "alternative" | "custom", request = "") =>
    run(`${base?.id ?? "new"}:${variant}`, async () => {
      const d = await generateDiagramVariant(settings, mode, lesson, base, variant, request);
      setDiagrams((list) => {
        if (!base) return [...list, d];
        const i = list.findIndex((x) => x.id === base.id);
        return [...list.slice(0, i + 1), d, ...list.slice(i + 1)];
      });
      if (variant === "custom") setQuestion("");
    });

  const repair = (d: Diagram) =>
    run(`${d.id}:repair`, async () => {
      const fixed = await repairDiagram(settings, d, renderErrors[d.id] ?? "errore di sintassi");
      setDiagrams((list) => list.map((x) => (x.id === d.id ? { ...x, mermaid: fixed } : x)));
    });

  return (
    <div className="space-y-4">
      {diagrams.length === 0 && !compact && (
        <p className="text-sm text-zinc-500">Nessun diagramma per questa lezione.</p>
      )}

      {diagrams.map((d) => (
        <Card key={d.id} className="p-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-zinc-100">{d.title}</h3>
              {d.variant !== "standard" && <Badge tone="indigo">{VARIANT_LABEL[d.variant]}</Badge>}
            </div>
            <div className="flex items-center gap-1">
              <Button
                size="sm"
                variant="ghost"
                title="Versione semplificata"
                disabled={!aiOnline || !!busy}
                loading={busy === `${d.id}:simplified`}
                onClick={() => addVariant(d, "simplified")}
              >
                <Lightbulb className="h-3.5 w-3.5" /> Semplifica
              </Button>
              <Button
                size="sm"
                variant="ghost"
                title="Rappresentazione alternativa"
                disabled={!aiOnline || !!busy}
                loading={busy === `${d.id}:alternative`}
                onClick={() => addVariant(d, "alternative")}
              >
                <Shuffle className="h-3.5 w-3.5" /> Variante
              </Button>
              <Button size="sm" variant="ghost" title="Mostra sorgente" onClick={() => setShowSource((s) => ({ ...s, [d.id]: !s[d.id] }))}>
                <Code className="h-3.5 w-3.5" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                title="Elimina diagramma"
                onClick={() => setDiagrams((list) => list.filter((x) => x.id !== d.id))}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>

          <div className="rounded-lg bg-zinc-950/60 p-2">
            <MermaidDiagram code={d.mermaid} onError={(msg) => setRenderErrors((r) => (r[d.id] === msg ? r : { ...r, [d.id]: msg }))} />
          </div>
          {renderErrors[d.id] && (
            <div className="mt-2">
              <Button size="sm" variant="secondary" disabled={!aiOnline} loading={busy === `${d.id}:repair`} onClick={() => repair(d)}>
                <Wand2 className="h-3.5 w-3.5" /> Ripara con AI
              </Button>
            </div>
          )}
          {d.caption && <p className="mt-2 text-sm text-zinc-400">{d.caption}</p>}
          {showSource[d.id] && (
            <textarea
              className="mt-2 h-40 w-full rounded-lg border border-zinc-800 bg-zinc-950 p-2 font-mono text-xs text-zinc-300"
              value={d.mermaid}
              onChange={(e) => setDiagrams((list) => list.map((x) => (x.id === d.id ? { ...x, mermaid: e.target.value } : x)))}
            />
          )}
        </Card>
      ))}

      {error && <ErrorBox>{error}</ErrorBox>}

      <Card className="p-4">
        <div className="mb-2 flex items-center gap-2 text-sm font-medium text-zinc-200">
          <Sparkles className="h-4 w-4 text-indigo-400" /> Qualcosa non è chiaro? Chiedi un&apos;illustrazione mirata
        </div>
        <div className="flex gap-2">
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && question.trim() && aiOnline && !busy) addVariant(null, "custom", question.trim());
            }}
            placeholder={aiOnline ? "Es. non capisco come cambia lo stato dopo il secondo passo…" : "Richiede il motore AI attivo"}
            disabled={!aiOnline}
            className="flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm outline-none focus:border-indigo-500 disabled:opacity-50"
          />
          <Button
            disabled={!aiOnline || !question.trim() || !!busy}
            loading={busy === "new:custom"}
            onClick={() => addVariant(null, "custom", question.trim())}
          >
            Genera
          </Button>
        </div>
      </Card>
    </div>
  );
}
