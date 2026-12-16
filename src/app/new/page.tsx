"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { BookOpen, Code2, FileText, GraduationCap, ListTree, Plus, ScanText, Sparkles, Telescope, Trash2, Upload, X } from "lucide-react";
import { extractFiles } from "@/lib/extractClient";
import { useStore } from "@/lib/store";
import { generatePlan } from "@/lib/ai/client";
import {
  MATERIAL_KIND_LABEL,
  type LessonKind, type LessonScope,
  type Material,
  type MaterialKind,
  type OcrMode,
  type Priority,
  type StudyMode,
  type Subject,
  type SubjectAnalysis,
} from "@/lib/types";
import { nowIso, uid } from "@/lib/utils";
import { OfflineNotice } from "@/components/AIStatusIndicator";
import { Badge, Button, Card, ErrorBox } from "@/components/ui";

interface DraftLesson {
  id: string;
  title: string;
  summary: string;
  kind: LessonKind;
  priority: Priority;
  scope?: LessonScope;
}
interface DraftBlock {
  id: string;
  title: string;
  description: string;
  lessons: DraftLesson[];
}

const input = "w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm outline-none focus:border-indigo-500";

const MANUAL_EXAMPLE = `# Fondamenti
- Introduzione e concetti base
- [code] Primo esercizio pratico
# Argomenti avanzati
- [high] Argomento importante per l'esame
- [code][high] Esercitazione d'esame`;

/** Parser del piano manuale: "# Blocco", "- Lezione", tag opzionali [code] [high] [low]. */
function parseManualPlan(text: string): DraftBlock[] {
  const blocks: DraftBlock[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("#")) {
      blocks.push({ id: uid("b"), title: line.replace(/^#+\s*/, ""), description: "", lessons: [] });
    } else if (/^[-*]/.test(line)) {
      if (!blocks.length) blocks.push({ id: uid("b"), title: "Blocco 1", description: "", lessons: [] });
      let title = line.replace(/^[-*]\s*/, "");
      let kind: LessonKind = "theory";
      let priority: Priority = "medium";
      title = title.replace(/\[(code|high|low|medium)\]/gi, (_, tag: string) => {
        const t = tag.toLowerCase();
        if (t === "code") kind = "coding";
        else priority = t as Priority;
        return "";
      });
      blocks[blocks.length - 1].lessons.push({ id: uid("l"), title: title.trim(), summary: "", kind, priority });
    }
  }
  return blocks.filter((b) => b.lessons.length > 0);
}

export default function NewSubjectPage() {
  const router = useRouter();
  const settings = useStore((s) => s.settings);
  const aiOnline = useStore((s) => s.ai.online);
  const addSubject = useStore((s) => s.addSubject);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [mode, setMode] = useState<StudyMode>("exam");
  const [examDate, setExamDate] = useState("");
  const [materials, setMaterials] = useState<Material[]>([]);
  const [pasteText, setPasteText] = useState("");
  const [pasteKind, setPasteKind] = useState<MaterialKind>("past-exam");
  const [uploading, setUploading] = useState(false);
  const [uploadErrors, setUploadErrors] = useState<string[]>([]);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [ocrMode, setOcrMode] = useState<OcrMode>("auto");
  const [genStatus, setGenStatus] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [plan, setPlan] = useState<DraftBlock[] | null>(null);
  const [analysis, setAnalysis] = useState<SubjectAnalysis | null>(null);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualText, setManualText] = useState(MANUAL_EXAMPLE);

  async function uploadFiles(files: FileList | null) {
    if (!files?.length) return;
    setUploading(true);
    setUploadErrors([]);
    setUploadStatus("Preparazione…");
    try {
      const results = await extractFiles(Array.from(files), ocrMode, (p) =>
        setUploadStatus(
          p.ocr
            ? `${p.file}: OCR slide ${p.page}/${p.total}${p.page === 0 ? " (al primo uso scarico i dati della lingua italiana…)" : ""}`
            : `${p.file}: lettura testo completata`,
        ),
      );
      const ok = results.filter((f) => !f.error);
      setUploadErrors(results.filter((f) => f.error).map((f) => `${f.name}: ${f.error}`));
      setMaterials((m) => [
        ...m,
        ...ok.map((f) => ({
          id: uid("mat"),
          name: f.name,
          kind: (/esam|exam|prova|compito|appello/i.test(f.name) ? "past-exam" : /programma|syllabus/i.test(f.name) ? "syllabus" : "material") as MaterialKind,
          text: f.text,
          pages: f.pages,
          ocrPages: f.ocrPages,
          addedAt: nowIso(),
        })),
      ]);
    } catch (err) {
      setUploadErrors([(err as Error).message]);
    } finally {
      setUploading(false);
      setUploadStatus(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function addPasted() {
    if (!pasteText.trim()) return;
    setMaterials((m) => [
      ...m,
      { id: uid("mat"), name: `${MATERIAL_KIND_LABEL[pasteKind]} (incollato)`, kind: pasteKind, text: pasteText.trim(), addedAt: nowIso() },
    ]);
    setPasteText("");
  }

  async function runGeneration() {
    if (!name.trim()) {
      setError("Inserisci il nome della materia.");
      return;
    }
    setGenerating(true);
    setError(null);
    try {
      const { plan: r, digests } = await generatePlan(
        settings,
        { name, description, mode, examDate: examDate || undefined, materials },
        setGenStatus,
      );
      // Le sintesi slide per slide restano sul materiale: rigenerare il piano non le ricalcola
      if (Object.keys(digests).length) {
        setMaterials((list) => list.map((m) => (digests[m.id] ? { ...m, digest: digests[m.id] } : m)));
      }
      setAnalysis(r.analysis ? { summary: r.analysis.summary, priorities: r.analysis.priorities } : null);
      setPlan(
        r.blocks.map((b) => ({
          id: uid("b"),
          title: b.title,
          description: b.description,
          lessons: b.lessons.map((l) => ({ id: uid("l"), ...l })),
        })),
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setGenerating(false);
      setGenStatus(null);
    }
  }

  function applyManualPlan() {
    const parsed = parseManualPlan(manualText);
    if (!parsed.length) {
      setError("Il piano manuale non contiene blocchi con lezioni.");
      return;
    }
    setError(null);
    setPlan(parsed);
    setManualOpen(false);
  }

  function create() {
    if (!plan || !name.trim()) return;
    const subject: Subject = {
      id: uid("sub"),
      name: name.trim(),
      description: description.trim(),
      mode,
      examDate: examDate || undefined,
      materials,
      analysis: analysis ?? undefined,
      createdAt: nowIso(),
      blocks: plan.map((b) => ({
        id: b.id,
        title: b.title,
        description: b.description,
        attempts: [],
        // core/extra ha senso solo in modalità Esame
        lessons: b.lessons.map(({ scope, ...l }) => ({ ...l, status: "todo" as const, ...(mode === "exam" && scope ? { scope } : {}) })),
      })),
    };
    addSubject(subject);
    router.push(`/subject/${subject.id}`);
  }

  const updateBlock = (bid: string, fn: (b: DraftBlock) => DraftBlock) =>
    setPlan((p) => p && p.map((b) => (b.id === bid ? fn(b) : b)));

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-8">
      <h1 className="text-2xl font-semibold">Nuova materia</h1>

      {/* ---------- Dati base ---------- */}
      <Card className="space-y-4">
        <div className="grid gap-4 md:grid-cols-2">
          <label className="space-y-1 text-sm">
            <span className="text-zinc-400">Nome materia *</span>
            <input className={input} value={name} onChange={(e) => setName(e.target.value)} placeholder="Es. Sistemi Operativi" />
          </label>
          {mode === "exam" && (
            <label className="space-y-1 text-sm">
              <span className="text-zinc-400">Data esame (opzionale)</span>
              <input type="date" className={input} value={examDate} onChange={(e) => setExamDate(e.target.value)} />
            </label>
          )}
        </div>
        <label className="block space-y-1 text-sm">
          <span className="text-zinc-400">Obiettivo / descrizione</span>
          <textarea
            className={input}
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Es. Esame scritto + orale, prof. chiede molto scheduling e memoria virtuale"
          />
        </label>

        <div className="grid gap-3 md:grid-cols-2">
          {(
            [
              ["exam", GraduationCap, "Esame universitario", "Focus mirato e conciso: analizza esami passati e programma, priorità agli argomenti che contano."],
              ["knowledge", Telescope, "Conoscenza / nuovo ambito", "Piano incrementale dai fondamenti ai concetti avanzati, anche senza materiali."],
            ] as const
          ).map(([value, Icon, title, desc]) => (
            <button
              key={value}
              onClick={() => setMode(value)}
              className={clsx(
                "rounded-xl border p-4 text-left transition-colors",
                mode === value ? "border-indigo-500 bg-indigo-950/30" : "border-zinc-800 hover:border-zinc-700",
              )}
            >
              <div className="flex items-center gap-2 font-medium">
                <Icon className="h-4 w-4" /> {title}
              </div>
              <p className="mt-1 text-sm text-zinc-400">{desc}</p>
            </button>
          ))}
        </div>
      </Card>

      {/* ---------- Materiali ---------- */}
      <Card className="space-y-4">
        <div>
          <h2 className="font-semibold">Materiali (opzionali)</h2>
          <p className="text-sm text-zinc-400">
            Slide e dispense in PDF, foto o screenshot di appunti, Markdown o TXT: programma del corso e soprattutto testi
            d&apos;esame passati. Le slide vengono lette una per una; quelle scansionate o fatte di immagini passano dall&apos;OCR.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <input
            ref={fileRef}
            type="file"
            multiple
            accept=".pdf,.md,.markdown,.txt,.png,.jpg,.jpeg,.webp"
            className="hidden"
            onChange={(e) => void uploadFiles(e.target.files)}
          />
          <Button variant="secondary" loading={uploading} onClick={() => fileRef.current?.click()}>
            <Upload className="h-4 w-4" /> Carica file
          </Button>
          <label className="flex items-center gap-2 text-sm text-zinc-400">
            <ScanText className="h-4 w-4" /> OCR
            <select
              value={ocrMode}
              disabled={uploading}
              onChange={(e) => setOcrMode(e.target.value as OcrMode)}
              className="rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1 text-xs"
            >
              <option value="auto">Automatico: slide senza testo o fatte di immagini (consigliato)</option>
              <option value="always">Tutte le slide: legge anche il testo dentro schemi e figure (più lento)</option>
              <option value="off">Disattivato: solo il testo del PDF</option>
            </select>
          </label>
        </div>
        {uploadStatus && <p className="text-sm text-indigo-300">{uploadStatus}</p>}
        {uploadErrors.map((e, i) => (
          <ErrorBox key={i}>{e}</ErrorBox>
        ))}

        {materials.length > 0 && (
          <ul className="space-y-2">
            {materials.map((m) => (
              <li key={m.id} className="rounded-lg border border-zinc-800 px-3 py-2 text-sm">
                <div className="flex items-center gap-3">
                <FileText className="h-4 w-4 shrink-0 text-zinc-500" />
                <span className="min-w-0 flex-1 truncate">{m.name}</span>
                <span className="text-xs text-zinc-500">
                  {m.pages ? `${m.pages} slide` : `${Math.max(1, Math.round(m.text.length / 1000))}k caratteri`}
                  {m.ocrPages?.length ? ` · ${m.ocrPages.length} lette con OCR` : ""}
                  {m.digest ? " · sintesi AI pronta" : ""}
                </span>
                <button
                  className="text-xs text-indigo-300 hover:underline"
                  onClick={() => setPreview((p) => (p === m.id ? null : m.id))}
                  title="Vedi il testo estratto"
                >
                  {preview === m.id ? "chiudi" : "anteprima"}
                </button>
                <select
                  value={m.kind}
                  onChange={(e) => setMaterials((list) => list.map((x) => (x.id === m.id ? { ...x, kind: e.target.value as MaterialKind } : x)))}
                  className="rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1 text-xs"
                >
                  {Object.entries(MATERIAL_KIND_LABEL).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
                <button onClick={() => setMaterials((list) => list.filter((x) => x.id !== m.id))} className="text-zinc-500 hover:text-red-400">
                  <X className="h-4 w-4" />
                </button>
                </div>
                {preview === m.id && (
                  <pre className="mt-2 max-h-72 overflow-y-auto whitespace-pre-wrap rounded-md bg-zinc-950 p-3 font-mono text-xs text-zinc-300">
                    {m.text}
                  </pre>
                )}
              </li>
            ))}
          </ul>
        )}

        <div className="space-y-2">
          <div className="flex items-center gap-2 text-sm text-zinc-400">
            Oppure incolla del testo come
            <select value={pasteKind} onChange={(e) => setPasteKind(e.target.value as MaterialKind)} className="rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1 text-xs">
              {Object.entries(MATERIAL_KIND_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <textarea className={input} rows={4} value={pasteText} onChange={(e) => setPasteText(e.target.value)} placeholder="Incolla qui domande d'esame, appunti, indice del programma…" />
          <Button size="sm" variant="secondary" disabled={!pasteText.trim()} onClick={addPasted}>
            <Plus className="h-3.5 w-3.5" /> Aggiungi testo
          </Button>
        </div>
      </Card>

      {/* ---------- Generazione piano ---------- */}
      <Card className="space-y-4">
        <h2 className="font-semibold">Piano di studio</h2>
        <OfflineNotice action="la generazione automatica del piano" />
        <div className="flex flex-wrap gap-2">
          <Button disabled={!aiOnline || !name.trim()} loading={generating} onClick={runGeneration}>
            <Sparkles className="h-4 w-4" />
            {generating ? "Analisi in corso…" : mode === "exam" ? "Analizza materiali e genera piano d'esame" : "Genera piano progressivo"}
          </Button>
          <Button variant="secondary" onClick={() => setManualOpen((o) => !o)}>
            <ListTree className="h-4 w-4" /> Crea piano manualmente
          </Button>
        </div>
        {generating && genStatus && <p className="text-sm text-indigo-300">{genStatus}</p>}
        {!generating && materials.reduce((n, m) => n + m.text.length, 0) > settings.maxContextChars && (
          <p className="text-xs text-zinc-500">
            I materiali superano il limite di un singolo prompt ({Math.round(settings.maxContextChars / 1000)}k caratteri): l&apos;AI li leggerà
            a gruppi di slide, ne farà una sintesi slide per slide e costruirà il piano su quella. Richiede qualche richiesta in più.
          </p>
        )}
        {error && <ErrorBox>{error}</ErrorBox>}

        {manualOpen && (
          <div className="space-y-2">
            <p className="text-xs text-zinc-400">
              Una riga <code># Blocco</code> per ogni blocco e <code>- Lezione</code> per ogni lezione. Tag opzionali: <code>[code]</code> per
              esercitazioni di programmazione, <code>[high]</code>/<code>[low]</code> per la priorità.
            </p>
            <textarea className={clsx(input, "font-mono")} rows={8} value={manualText} onChange={(e) => setManualText(e.target.value)} />
            <Button size="sm" onClick={applyManualPlan}>
              Usa questo piano
            </Button>
          </div>
        )}

        {analysis && (
          <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-4 text-sm">
            <div className="font-medium">Analisi</div>
            <p className="mt-1 text-zinc-400">{analysis.summary}</p>
            {analysis.priorities.length > 0 && (
              <ul className="mt-2 space-y-1">
                {analysis.priorities.map((p, i) => (
                  <li key={i} className="flex gap-2">
                    <Badge tone={p.weight === "high" ? "red" : p.weight === "medium" ? "amber" : "zinc"}>{p.weight}</Badge>
                    <span>
                      <strong>{p.topic}</strong> <span className="text-zinc-500">— {p.reason}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {plan && (
          <div className="space-y-3">
            <p className="text-sm text-zinc-400">Rivedi e modifica il piano prima di creare la materia.</p>
            {plan.map((b, bi) => (
              <div key={b.id} className="rounded-lg border border-zinc-800 p-3">
                <div className="flex items-center gap-2">
                  <span className="text-sm text-zinc-500">{bi + 1}.</span>
                  <input
                    className={clsx(input, "font-medium")}
                    value={b.title}
                    onChange={(e) => updateBlock(b.id, (x) => ({ ...x, title: e.target.value }))}
                  />
                  <button onClick={() => setPlan((p) => p && p.filter((x) => x.id !== b.id))} className="text-zinc-500 hover:text-red-400" title="Elimina blocco">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <ul className="mt-2 space-y-1 pl-6">
                  {b.lessons.map((l) => (
                    <li key={l.id} className="flex items-center gap-2">
                      <button
                        title="Cambia tipo"
                        onClick={() =>
                          updateBlock(b.id, (x) => ({
                            ...x,
                            lessons: x.lessons.map((y) => (y.id === l.id ? { ...y, kind: y.kind === "coding" ? "theory" : "coding" } : y)),
                          }))
                        }
                        className="rounded p-1 hover:bg-zinc-800"
                      >
                        {l.kind === "coding" ? <Code2 className="h-4 w-4 text-emerald-400" /> : <BookOpen className="h-4 w-4 text-sky-400" />}
                      </button>
                      <input
                        className="flex-1 rounded-md border border-transparent bg-transparent px-2 py-1 text-sm hover:border-zinc-800 focus:border-indigo-500 focus:outline-none"
                        value={l.title}
                        onChange={(e) =>
                          updateBlock(b.id, (x) => ({ ...x, lessons: x.lessons.map((y) => (y.id === l.id ? { ...y, title: e.target.value } : y)) }))
                        }
                      />
                      <select
                        value={l.priority}
                        onChange={(e) =>
                          updateBlock(b.id, (x) => ({
                            ...x,
                            lessons: x.lessons.map((y) => (y.id === l.id ? { ...y, priority: e.target.value as Priority } : y)),
                          }))
                        }
                        className="rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1 text-xs"
                      >
                        <option value="high">alta</option>
                        <option value="medium">media</option>
                        <option value="low">bassa</option>
                      </select>
                      {mode === "exam" && (
                        <select
                          value={l.scope ?? "core"}
                          title="Programma d'esame o approfondimento facoltativo"
                          onChange={(e) =>
                            updateBlock(b.id, (x) => ({
                              ...x,
                              lessons: x.lessons.map((y) => (y.id === l.id ? { ...y, scope: e.target.value as LessonScope } : y)),
                            }))
                          }
                          className="rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1 text-xs"
                        >
                          <option value="core">programma</option>
                          <option value="extra">extra</option>
                        </select>
                      )}
                      <button
                        onClick={() => updateBlock(b.id, (x) => ({ ...x, lessons: x.lessons.filter((y) => y.id !== l.id) }))}
                        className="text-zinc-500 hover:text-red-400"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                  <li>
                    <button
                      className="flex items-center gap-1 px-1 py-1 text-xs text-indigo-300 hover:underline"
                      onClick={() =>
                        updateBlock(b.id, (x) => ({
                          ...x,
                          lessons: [...x.lessons, { id: uid("l"), title: "Nuova lezione", summary: "", kind: "theory", priority: "medium" }],
                        }))
                      }
                    >
                      <Plus className="h-3 w-3" /> Aggiungi lezione
                    </button>
                  </li>
                </ul>
              </div>
            ))}
            <div className="flex justify-end">
              <Button disabled={!name.trim() || !plan.length || plan.some((b) => !b.lessons.length)} onClick={create}>
                Crea materia
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
