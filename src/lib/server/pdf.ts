import "server-only";
import { mkdir } from "fs/promises";
import path from "path";
import type { OcrMode } from "../types";

// Estrazione del testo da PDF e immagini, slide per slide.
// - Il testo "nativo" del PDF viene sempre letto.
// - Le pagine con poco testo o coperte in gran parte da immagini (slide
//   scansionate, schemi incollati come figura) vengono rese come immagine e
//   lette con l'OCR (tesseract.js, italiano + inglese, tutto in locale).
// - Il risultato è un testo con un'intestazione per slide: "[Slide N]" oppure
//   "[Slide N · OCR]", così l'AI lavora davvero slide per slide.

const OCR_LANGS = "ita+eng";
const OCR_CACHE = path.join(process.cwd(), "data", ".ocr-cache"); // dati delle lingue, scaricati al primo uso
const RENDER_SCALE = 2; // risoluzione del rendering: più alta = OCR più preciso ma più lento
const MIN_NATIVE_CHARS = 40; // sotto questa soglia la pagina è considerata "senza testo"

export interface ExtractProgress {
  page: number;
  total: number;
  ocr: boolean;
}

export interface ExtractResult {
  text: string;
  pages: number;
  ocrPages: number[];
}

type OcrWorker = Awaited<ReturnType<(typeof import("tesseract.js"))["createWorker"]>>;

async function createOcrWorker(): Promise<OcrWorker> {
  const { createWorker } = await import("tesseract.js");
  // tesseract.js non crea la cartella della cache: senza questa riga riscaricherebbe le lingue a ogni uso
  await mkdir(OCR_CACHE, { recursive: true });
  return createWorker(OCR_LANGS, 1, {
    cachePath: OCR_CACHE,
    // tesseract stampa avvisi innocui (es. file "special-words" mancanti): li silenziamo
    logger: () => {},
    errorHandler: () => {},
  });
}

/** Pulisce il testo dell'OCR: simboli dei punti elenco, spazi, righe vuote o rumorose. */
function cleanOcr(text: string): string {
  return text
    .split("\n")
    .map((l) => l.replace(/^\s*[*+»«•·¢©®>-]\s+/, "• ").replace(/\s{2,}/g, " ").trim())
    .filter((l) => l.length >= 2 && /[\p{L}\p{N}]/u.test(l))
    .join("\n");
}

function normalizeLine(l: string): string {
  return l.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}

/** Unisce testo nativo e OCR: aggiunge solo le righe dell'OCR che non sono già nel testo nativo. */
function mergeTexts(native: string, ocr: string): string {
  if (native.replace(/\s/g, "").length < MIN_NATIVE_CHARS) return ocr || native;
  const nativeNorm = normalizeLine(native);
  const extra = ocr.split("\n").filter((l) => {
    const n = normalizeLine(l);
    return n.length >= 4 && !nativeNorm.includes(n);
  });
  return extra.length ? `${native}\n(testo nelle immagini, letto con OCR)\n${extra.join("\n")}` : native;
}

function needsOcr(mode: OcrMode, textLength: number, imageCoverage: number): boolean {
  if (mode === "off") return false;
  if (mode === "always") return true;
  // auto: pagina quasi senza testo, oppure dominata da immagini con poco testo
  return textLength < MIN_NATIVE_CHARS || (imageCoverage >= 0.35 && textLength < 400);
}

export async function extractPdf(
  buf: ArrayBuffer,
  mode: OcrMode,
  onProgress?: (p: ExtractProgress) => void,
): Promise<ExtractResult> {
  const { getDocumentProxy, extractText, inspectPages, renderPageAsImage } = await import("unpdf");
  const bytes = new Uint8Array(buf);
  const pdf = await getDocumentProxy(bytes.slice());
  const { text } = await extractText(pdf, { mergePages: false });
  const nativePages = (Array.isArray(text) ? text : [text]).map((t) => t.trim());
  const total = pdf.numPages;

  let inspection: { textLength: number; imageCoverage: number }[] = [];
  if (mode !== "off") {
    inspection = (await inspectPages(pdf)).pages;
  }

  const toOcr = new Set<number>();
  for (let i = 0; i < total; i++) {
    const info = inspection[i] ?? { textLength: nativePages[i]?.replace(/\s/g, "").length ?? 0, imageCoverage: 0 };
    if (needsOcr(mode, info.textLength, info.imageCoverage)) toOcr.add(i);
  }

  const ocrTexts = new Map<number, string>();
  if (toOcr.size) {
    // Due worker in parallelo se le pagine da leggere sono molte
    const workerCount = toOcr.size > 4 ? 2 : 1;
    onProgress?.({ page: 0, total: toOcr.size, ocr: true }); // avvio OCR (al primo uso scarica i dati della lingua)
    const workers = await Promise.all(Array.from({ length: workerCount }, createOcrWorker));
    const queue = [...toOcr].sort((a, b) => a - b);
    let done = 0;
    try {
      await Promise.all(
        workers.map(async (worker) => {
          for (let i = queue.shift(); i !== undefined; i = queue.shift()) {
            const png = await renderPageAsImage(pdf, i + 1, {
              canvasImport: () => import("@napi-rs/canvas"),
              scale: RENDER_SCALE,
            });
            const { data } = await worker.recognize(Buffer.from(png));
            ocrTexts.set(i, cleanOcr(data.text));
            done++;
            onProgress?.({ page: done, total: toOcr.size, ocr: true });
          }
        }),
      );
    } finally {
      await Promise.all(workers.map((w) => w.terminate().catch(() => {})));
    }
  } else {
    onProgress?.({ page: total, total, ocr: false });
  }

  const ocrPages: number[] = [];
  const parts: string[] = [];
  for (let i = 0; i < total; i++) {
    const native = nativePages[i] ?? "";
    const ocr = ocrTexts.get(i);
    let body = native;
    let usedOcr = false;
    if (ocr !== undefined) {
      body = mergeTexts(native, ocr);
      usedOcr = body !== native;
    }
    if (usedOcr) ocrPages.push(i + 1);
    parts.push(`[Slide ${i + 1}${usedOcr ? " · OCR" : ""}]\n${body.trim() || "(nessun testo leggibile)"}`);
  }

  return { text: parts.join("\n\n"), pages: total, ocrPages };
}

/** OCR di una singola immagine (foto di appunti, screenshot di slide). */
export async function extractImage(buf: ArrayBuffer): Promise<ExtractResult> {
  const worker = await createOcrWorker();
  try {
    const { data } = await worker.recognize(Buffer.from(buf));
    const text = cleanOcr(data.text);
    return { text: `[Slide 1 · OCR]\n${text || "(nessun testo leggibile)"}`, pages: 1, ocrPages: [1] };
  } finally {
    await worker.terminate().catch(() => {});
  }
}
