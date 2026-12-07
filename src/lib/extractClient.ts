"use client";

import type { OcrMode } from "./types";

export interface ExtractedFile {
  name: string;
  text: string;
  pages?: number;
  ocrPages?: number[];
  error?: string;
}

export interface ExtractProgressEvent {
  file: string;
  page: number;
  total: number;
  ocr: boolean;
}

/**
 * Invia i file a /api/extract e legge la risposta NDJSON riga per riga,
 * notificando l'avanzamento (utile per l'OCR, che richiede tempo).
 */
export async function extractFiles(
  files: File[],
  ocr: OcrMode,
  onProgress?: (p: ExtractProgressEvent) => void,
): Promise<ExtractedFile[]> {
  const form = new FormData();
  files.forEach((f) => form.append("files", f));
  form.append("ocr", ocr);

  const res = await fetch("/api/extract", { method: "POST", body: form });
  if (!res.ok || !res.body) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error ?? `HTTP ${res.status}`);
  }

  const results: ExtractedFile[] = [];
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  const handle = (line: string) => {
    if (!line.trim()) return;
    const ev = JSON.parse(line) as { type: string } & Record<string, unknown>;
    if (ev.type === "progress") onProgress?.(ev as unknown as ExtractProgressEvent);
    else if (ev.type === "file") results.push(ev as unknown as ExtractedFile);
  };
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let nl: number;
    while ((nl = buffer.indexOf("\n")) !== -1) {
      handle(buffer.slice(0, nl));
      buffer = buffer.slice(nl + 1);
    }
  }
  handle(buffer + decoder.decode());
  return results;
}
