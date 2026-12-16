import { extractImage, extractPdf } from "@/lib/server/pdf";
import { Limiter } from "@/lib/server/queue";
import type { OcrMode } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 900;

const MAX_FILE_BYTES = 50 * 1024 * 1024;
const MAX_FILES = 20;
const MAX_TOTAL_BYTES = 200 * 1024 * 1024;
const MAX_CHARS_PER_FILE = 400_000;

// PDF e immagini si leggono uno alla volta: l'OCR usa molta CPU e memoria.
const heavy = new Limiter(1, 10);
// Ogni richiesta tiene in memoria i suoi file: oltre questo numero si risponde 429.
const MAX_REQUESTS = 3;
let activeRequests = 0;

const TEXT_EXT = /\.(md|markdown|txt|text|csv|json|c|h|cpp|py|java|js|ts|sql|rs)$/;
const IMAGE_EXT = /\.(png|jpe?g|webp|bmp|gif|tiff?)$/;

/**
 * Estrae il testo dai file caricati. La risposta è uno stream NDJSON (una riga
 * JSON per evento) così il client può mostrare l'avanzamento dell'OCR:
 *   {"type":"progress","file":"x.pdf","page":3,"total":40,"ocr":true}
 *   {"type":"file","name":"x.pdf","text":"...","pages":40,"ocrPages":[2,5]}
 *   {"type":"file","name":"y.docx","text":"","error":"formato non supportato"}
 *   {"type":"done"}
 */
export async function POST(req: Request) {
  if (activeRequests >= MAX_REQUESTS) {
    return Response.json({ error: "Altri file sono già in lettura: riprova quando hanno finito." }, { status: 429 });
  }
  activeRequests++;
  try {
    const response = await extract(req, () => activeRequests--);
    // Richiesta rifiutata prima di iniziare la lettura: il posto si libera subito
    if (!response.ok) activeRequests--;
    return response;
  } catch (err) {
    activeRequests--;
    throw err;
  }
}

/** `onEnd` viene chiamato una sola volta, quando lo stream di una risposta valida è finito. */
async function extract(req: Request, onEnd: () => void): Promise<Response> {
  const form = await req.formData().catch(() => null);
  if (!form) return Response.json({ error: "Richiesta multipart non valida" }, { status: 400 });

  const files = form.getAll("files").filter((f): f is File => f instanceof File);
  if (files.length > MAX_FILES) {
    return Response.json({ error: `Troppi file: al massimo ${MAX_FILES} per volta.` }, { status: 413 });
  }
  if (files.reduce((sum, f) => sum + f.size, 0) > MAX_TOTAL_BYTES) {
    return Response.json({ error: "File troppo grandi: al massimo 200 MB in tutto." }, { status: 413 });
  }
  const modeRaw = String(form.get("ocr") ?? "auto");
  const mode: OcrMode = modeRaw === "always" || modeRaw === "off" ? modeRaw : "auto";

  const encoder = new TextEncoder();
  let cancelled = false;
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (obj: unknown) => {
        if (cancelled) return;
        try {
          controller.enqueue(encoder.encode(JSON.stringify(obj) + "\n"));
        } catch {
          cancelled = true; // connessione chiusa
        }
      };
      for (const file of files) {
        if (cancelled) break; // pagina chiusa: inutile leggere i file rimasti
        try {
          if (file.size > MAX_FILE_BYTES) throw new Error("file troppo grande (max 50 MB)");
          const lower = file.name.toLowerCase();
          let text: string;
          let pages: number | undefined;
          let ocrPages: number[] | undefined;

          if (lower.endsWith(".pdf") || file.type === "application/pdf") {
            const r = await heavy.run(async () =>
              extractPdf(await file.arrayBuffer(), mode, (p) => send({ type: "progress", file: file.name, ...p })),
            );
            ({ text, pages, ocrPages } = r);
          } else if (IMAGE_EXT.test(lower) || file.type.startsWith("image/")) {
            if (mode === "off") throw new Error("per leggere le immagini serve l'OCR (attivalo)");
            send({ type: "progress", file: file.name, page: 0, total: 1, ocr: true });
            ({ text, pages, ocrPages } = await heavy.run(async () => extractImage(await file.arrayBuffer())));
          } else if (TEXT_EXT.test(lower) || file.type.startsWith("text/")) {
            text = await file.text();
          } else {
            throw new Error("formato non supportato (usa PDF, immagini, MD o TXT)");
          }

          text = text.replace(/\u0000/g, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
          if (!text.replace(/\[Slide \d+[^\]]*\]|\(nessun testo leggibile\)/g, "").trim()) {
            throw new Error(mode === "off" ? "nessun testo estraibile: prova ad attivare l'OCR" : "nessun testo leggibile, nemmeno con l'OCR");
          }
          send({ type: "file", name: file.name, text: text.slice(0, MAX_CHARS_PER_FILE), pages, ocrPages });
        } catch (err) {
          send({ type: "file", name: file.name, text: "", error: (err as Error).message });
        }
      }
      send({ type: "done" });
      onEnd();
      if (!cancelled) controller.close();
    },
    cancel() {
      cancelled = true;
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}
