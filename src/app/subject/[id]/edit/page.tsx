"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useRef, useState } from "react";
import clsx from "clsx";
import { ArrowDown, ArrowUp, BookOpen, Code2, FileText, GraduationCap, Plus, Telescope, Trash2, Upload, X } from "lucide-react";
import { findSubject, useStore } from "@/lib/store";
import { extractFiles } from "@/lib/extractClient";
import { MATERIAL_KIND_LABEL, type Block, type Lesson, type MaterialKind, type OcrMode, type Priority, type Subject } from "@/lib/types";
import { nowIso, uid } from "@/lib/utils";
import { todayStr } from "@/lib/dates";
import { Button, Card, ErrorBox } from "@/components/ui";

const input = "w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm outline-none focus:border-indigo-500";
const select = "rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1 text-xs";
const iconBtn = "rounded p-1 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200 disabled:opacity-30 disabled:hover:bg-transparent";

function move<T>(list: T[], i: number, delta: number): T[] {
  const j = i + delta;
  if (j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

function guessKind(name: string): MaterialKind {
  if (/esam|exam|prova|compito|appello/i.test(name)) return "past-exam";
  if (/programma|syllabus/i.test(name)) return "syllabus";
  return "material";
}

function editable(s: Subject) {
  return JSON.stringify([s.name, s.description, s.mode, s.examDate ?? "", s.materials, s.blocks]);
}

function hasWork(lesson: Lesson) {
  return !!lesson.content || lesson.status !== "todo" || !!lesson.recalls?.length;
}

export default function EditSubjectPage() {
  const { id } = useParams<{ id: string }>();
  const subject = useStore((s) => findSubject(s.subjects, id));
  if (!subject) return <div className="p-10 text-zinc-400">Materia non trovata.</div>;
  return <EditForm key={subject.id} subject={subject} />;
}

function EditForm({ subject }: { subject: Subject }) {
  const router = useRouter();
  const updateSubject = useStore((s) => s.updateSubject);
  const deleteSubject = useStore((s) => s.deleteSubject);

  const [draft, setDraft] = useState<Subject>(subject);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [uploadErrors, setUploadErrors] = useState<string[]>([]);
  const [ocrMode, setOcrMode] = useState<OcrMode>("auto");
  const [pasteText, setPasteText] = useState("");
  const [pasteKind, setPasteKind] = useState<MaterialKind>("notes");
  const fileRef = useRef<HTMLInputElement>(null);

  const patch = (p: Partial<Subject>) => setDraft((d) => ({ ...d, ...p }));
  const setBlocks = (fn: (blocks: Block[]) => Block[]) => setDraft((d) => ({ ...d, blocks: fn(d.blocks) }));
  const setBlock = (bid: string, fn: (b: Block) => Block) => setBlocks((bs) => bs.map((b) => (b.id === bid ? fn(b) : b)));
  const setLesson = (bid: string, lid: string, fn: (l: Lesson) => Lesson) =>
    setBlock(bid, (b) => ({ ...b, lessons: b.lessons.map((l) => (l.id === lid ? fn(l) : l)) }));

  const changed = editable(draft) !== editable(subject);

  async function uploadFiles(files: FileList | null) {
    if (!files?.length) return;
    setUploading(true);
    setUploadErrors([]);
    setUploadStatus("Preparazione…");
    try {
      const results = await extractFiles(Array.from(files), ocrMode, (p) =>
        setUploadStatus(p.ocr ? `${p.file}: OCR slide ${p.page}/${p.total}` : `${p.file}: lettura testo completata`),
      );
      setUploadErrors(results.filter((f) => f.error).map((f) => `${f.name}: ${f.error}`));
      const added = results
        .filter((f) => !f.error)
        .map((f) => ({ id: uid("mat"), name: f.name, kind: guessKind(f.name), text: f.text, pages: f.pages, ocrPages: f.ocrPages, addedAt: nowIso() }));
      setDraft((d) => ({ ...d, materials: [...d.materials, ...added] }));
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
    const material = { id: uid("mat"), name: `${MATERIAL_KIND_LABEL[pasteKind]} (incollato)`, kind: pasteKind, text: pasteText.trim(), addedAt: nowIso() };
    setDraft((d) => ({ ...d, materials: [...d.materials, material] }));
    setPasteText("");
  }

  function removeLesson(bid: string, lesson: Lesson) {
    if (hasWork(lesson) && !confirm(`"${lesson.title}" ha già contenuti o progressi. Eliminarla comunque?`)) return;
    setBlock(bid, (b) => ({ ...b, lessons: b.lessons.filter((l) => l.id !== lesson.id) }));
  }

  function removeBlock(block: Block) {
    const busy = block.lessons.some(hasWork) || block.attempts.length > 0;
    if (busy && !confirm(`Il blocco "${block.title}" ha lezioni studiate o esamini svolti. Eliminarlo con tutto il contenuto?`)) return;
    setBlocks((bs) => bs.filter((b) => b.id !== block.id));
  }

  function save() {
    const name = draft.name.trim();
    if (!name) return setError("Il nome della materia non può essere vuoto.");
    const blocks = draft.blocks
      .map((b) => ({ ...b, title: b.title.trim() || "Blocco senza titolo", lessons: b.lessons.map((l) => ({ ...l, title: l.title.trim() || "Lezione senza titolo" })) }))
      .filter((b) => b.lessons.length > 0);
    if (!blocks.length) return setError("Serve almeno un blocco con una lezione.");
    const planChanged = draft.examDate !== subject.examDate || JSON.stringify(blocks) !== JSON.stringify(subject.blocks) || draft.mode !== subject.mode;
    updateSubject(subject.id, (s) => ({
      ...s,
      name,
      description: draft.description.trim(),
      mode: draft.mode,
      examDate: draft.examDate || undefined,
      materials: draft.materials,
      blocks,
      ...(planChanged ? { dayPlan: undefined, globalDayPlan: undefined } : {}),
    }));
    router.push(`/subject/${subject.id}`);
  }

  function remove() {
    if (!confirm(`Eliminare definitivamente "${subject.name}" con lezioni, esamini, flashcard e storico?`)) return;
    deleteSubject(subject.id);
    router.push("/");
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href={`/subject/${subject.id}`} className="text-xs text-zinc-500 hover:text-zinc-300">
            {subject.name}
          </Link>
          <h1 className="mt-1 text-2xl font-semibold">Modifica materia</h1>
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={() => router.push(`/subject/${subject.id}`)}>
            Annulla
          </Button>
          <Button disabled={!changed} onClick={save}>
            Salva modifiche
          </Button>
        </div>
      </div>

      {error && <ErrorBox>{error}</ErrorBox>}

      <Card className="space-y-4">
        <h2 className="font-semibold">Dati della materia</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <label className="space-y-1 text-sm">
            <span className="text-zinc-400">Nome materia *</span>
            <input className={input} value={draft.name} onChange={(e) => patch({ name: e.target.value })} />
          </label>
          <label className="space-y-1 text-sm">
            <span className="text-zinc-400">Data esame</span>
            <div className="flex gap-2">
              <input type="date" min={todayStr()} className={input} value={draft.examDate ?? ""} onChange={(e) => patch({ examDate: e.target.value || undefined })} />
              {draft.examDate && (
                <Button variant="ghost" size="sm" onClick={() => patch({ examDate: undefined })} title="Togli la data">
                  <X className="h-4 w-4" />
                </Button>
              )}
            </div>
          </label>
        </div>
        <label className="block space-y-1 text-sm">
          <span className="text-zinc-400">Obiettivo / descrizione</span>
          <textarea className={input} rows={2} value={draft.description} onChange={(e) => patch({ description: e.target.value })} />
        </label>
        <div className="grid gap-3 md:grid-cols-2">
          {(
            [
              ["exam", GraduationCap, "Esame universitario", "Programma ed extra separati, priorità a esami passati e programma."],
              ["knowledge", Telescope, "Conoscenza / nuovo ambito", "Percorso graduale: tutte le lezioni fanno parte del programma."],
            ] as const
          ).map(([value, Icon, title, desc]) => (
            <button
              key={value}
              onClick={() => patch({ mode: value })}
              className={clsx(
                "rounded-xl border p-4 text-left transition-colors",
                draft.mode === value ? "border-indigo-500 bg-indigo-950/30" : "border-zinc-800 hover:border-zinc-700",
              )}
            >
              <div className="flex items-center gap-2 font-medium">
                <Icon className="h-4 w-4" /> {title}
              </div>
              <p className="mt-1 text-sm text-zinc-400">{desc}</p>
            </button>
          ))}
        </div>
        {draft.mode !== subject.mode && (
          <p className="text-xs text-zinc-500">
            Le lezioni e gli esamini già generati restano come sono. Le nuove lezioni useranno lo stile della modalità scelta.
          </p>
        )}
      </Card>

      <Card className="space-y-4">
        <div>
          <h2 className="font-semibold">Materiali</h2>
          <p className="text-sm text-zinc-400">Servono all&apos;AI per le prossime lezioni, esamini e simulazioni. Il piano già creato non cambia.</p>
        </div>
        {draft.materials.length > 0 ? (
          <ul className="space-y-2">
            {draft.materials.map((m) => (
              <li key={m.id} className="flex items-center gap-3 rounded-lg border border-zinc-800 px-3 py-2 text-sm">
                <FileText className="h-4 w-4 shrink-0 text-zinc-500" />
                <span className="min-w-0 flex-1 truncate">{m.name}</span>
                <span className="text-xs text-zinc-500">
                  {m.pages ? `${m.pages} slide` : `${Math.max(1, Math.round(m.text.length / 1000))}k caratteri`}
                </span>
                <select
                  value={m.kind}
                  onChange={(e) => patch({ materials: draft.materials.map((x) => (x.id === m.id ? { ...x, kind: e.target.value as MaterialKind } : x)) })}
                  className={select}
                >
                  {Object.entries(MATERIAL_KIND_LABEL).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
                <button className={iconBtn} title="Rimuovi" onClick={() => patch({ materials: draft.materials.filter((x) => x.id !== m.id) })}>
                  <X className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-zinc-500">Nessun materiale.</p>
        )}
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
            OCR
            <select value={ocrMode} disabled={uploading} onChange={(e) => setOcrMode(e.target.value as OcrMode)} className={select}>
              <option value="auto">Automatico</option>
              <option value="always">Tutte le slide</option>
              <option value="off">Disattivato</option>
            </select>
          </label>
        </div>
        {uploadStatus && <p className="text-sm text-indigo-300">{uploadStatus}</p>}
        {uploadErrors.map((e) => (
          <ErrorBox key={e}>{e}</ErrorBox>
        ))}
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-sm text-zinc-400">
            Oppure incolla del testo come
            <select value={pasteKind} onChange={(e) => setPasteKind(e.target.value as MaterialKind)} className={select}>
              {Object.entries(MATERIAL_KIND_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <textarea className={input} rows={3} value={pasteText} onChange={(e) => setPasteText(e.target.value)} />
          <Button size="sm" variant="secondary" disabled={!pasteText.trim()} onClick={addPasted}>
            <Plus className="h-3.5 w-3.5" /> Aggiungi testo
          </Button>
        </div>
      </Card>

      <Card className="space-y-4">
        <div>
          <h2 className="font-semibold">Piano di studio</h2>
          <p className="text-sm text-zinc-400">
            Rinomina, riordina o elimina blocchi e lezioni. Il tipo si cambia solo finché la lezione non è stata generata.
          </p>
        </div>
        {draft.blocks.map((b, bi) => (
          <div key={b.id} className="rounded-lg border border-zinc-800 p-3">
            <div className="flex items-center gap-2">
              <span className="text-sm text-zinc-500">{bi + 1}.</span>
              <input
                className={clsx(input, "font-medium")}
                value={b.title}
                onChange={(e) => setBlock(b.id, (x) => ({ ...x, title: e.target.value }))}
              />
              <button className={iconBtn} title="Sposta su" disabled={bi === 0} onClick={() => setBlocks((bs) => move(bs, bi, -1))}>
                <ArrowUp className="h-4 w-4" />
              </button>
              <button className={iconBtn} title="Sposta giù" disabled={bi === draft.blocks.length - 1} onClick={() => setBlocks((bs) => move(bs, bi, 1))}>
                <ArrowDown className="h-4 w-4" />
              </button>
              <button className={clsx(iconBtn, "hover:text-red-400")} title="Elimina blocco" onClick={() => removeBlock(b)}>
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
            <ul className="mt-2 space-y-1 pl-6">
              {b.lessons.map((l, li) => (
                <li key={l.id} className="flex items-center gap-2">
                  <button
                    title={l.content ? "Lezione già generata: il tipo non si può cambiare" : "Cambia tipo"}
                    disabled={!!l.content}
                    onClick={() => setLesson(b.id, l.id, (x) => ({ ...x, kind: x.kind === "coding" ? "theory" : "coding" }))}
                    className={iconBtn}
                  >
                    {l.kind === "coding" ? <Code2 className="h-4 w-4 text-emerald-400" /> : <BookOpen className="h-4 w-4 text-sky-400" />}
                  </button>
                  <input
                    className="min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-2 py-1 text-sm hover:border-zinc-800 focus:border-indigo-500 focus:outline-none"
                    value={l.title}
                    onChange={(e) => setLesson(b.id, l.id, (x) => ({ ...x, title: e.target.value }))}
                  />
                  <select
                    value={l.priority}
                    onChange={(e) => setLesson(b.id, l.id, (x) => ({ ...x, priority: e.target.value as Priority }))}
                    className={select}
                  >
                    <option value="high">alta</option>
                    <option value="medium">media</option>
                    <option value="low">bassa</option>
                  </select>
                  {draft.mode === "exam" && (
                    <select
                      value={l.scope ?? "core"}
                      onChange={(e) => setLesson(b.id, l.id, (x) => ({ ...x, scope: e.target.value as Lesson["scope"] }))}
                      className={select}
                    >
                      <option value="core">programma</option>
                      <option value="extra">extra</option>
                    </select>
                  )}
                  <button className={iconBtn} title="Sposta su" disabled={li === 0} onClick={() => setBlock(b.id, (x) => ({ ...x, lessons: move(x.lessons, li, -1) }))}>
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    className={iconBtn}
                    title="Sposta giù"
                    disabled={li === b.lessons.length - 1}
                    onClick={() => setBlock(b.id, (x) => ({ ...x, lessons: move(x.lessons, li, 1) }))}
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button className={clsx(iconBtn, "hover:text-red-400")} title="Elimina lezione" onClick={() => removeLesson(b.id, l)}>
                    <X className="h-4 w-4" />
                  </button>
                </li>
              ))}
              <li>
                <button
                  className="flex items-center gap-1 px-1 py-1 text-xs text-indigo-300 hover:underline"
                  onClick={() =>
                    setBlock(b.id, (x) => ({
                      ...x,
                      lessons: [...x.lessons, { id: uid("l"), title: "Nuova lezione", summary: "", kind: "theory", priority: "medium", status: "todo" }],
                    }))
                  }
                >
                  <Plus className="h-3 w-3" /> Aggiungi lezione
                </button>
              </li>
            </ul>
          </div>
        ))}
        <Button
          size="sm"
          variant="secondary"
          onClick={() =>
            setBlocks((bs) => [
              ...bs,
              {
                id: uid("b"),
                title: "Nuovo blocco",
                description: "",
                attempts: [],
                lessons: [{ id: uid("l"), title: "Nuova lezione", summary: "", kind: "theory", priority: "medium", status: "todo" }],
              },
            ])
          }
        >
          <Plus className="h-3.5 w-3.5" /> Aggiungi blocco
        </Button>
      </Card>

      <Card className="flex flex-wrap items-center justify-between gap-3 border-red-900/60">
        <div>
          <h2 className="font-semibold text-red-300">Elimina materia</h2>
          <p className="text-sm text-zinc-400">Cancella lezioni, esamini, flashcard e storico. Non si può annullare.</p>
        </div>
        <Button variant="ghost" onClick={remove} className="text-red-400 hover:text-red-300">
          <Trash2 className="h-4 w-4" /> Elimina materia
        </Button>
      </Card>

      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={() => router.push(`/subject/${subject.id}`)}>
          Annulla
        </Button>
        <Button disabled={!changed} onClick={save}>
          Salva modifiche
        </Button>
      </div>
    </div>
  );
}
