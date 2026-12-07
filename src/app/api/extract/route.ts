import { extractImage, extractPdf } from "@/lib/server/pdf";
import type { OcrMode } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 900;

const MAX_FILE_BYTES = 50 * 1024 * 1024;
const MAX_CHARS_PER_FILE = 400_000;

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
  const form = await req.formData().catch(() => null);
  if (!form) return Response.json({ error: "Richiesta multipart non valida" }, { status: 400 });

  const files = form.getAll("files").filter((f): f is File => f instanceof File);
  const modeRaw = String(form.get("ocr") ?? "auto");
  const mode: OcrMode = modeRaw === "always" || modeRaw === "off" ? modeRaw : "auto";

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (obj: unknown) => controller.enqueue(encoder.encode(JSON.stringify(obj) + "\n"));
      for (const file of files) {
        try {
          if (file.size > MAX_FILE_BYTES) throw new Error("file troppo grande (max 50 MB)");
          const lower = file.name.toLowerCase();
          let text: string;
          let pages: number | undefined;
          let ocrPages: number[] | undefined;

          if (lower.endsWith(".pdf") || file.type === "application/pdf") {
            const r = await extractPdf(await file.arrayBuffer(), mode, (p) => send({ type: "progress", file: file.name, ...p }));
            ({ text, pages, ocrPages } = r);
          } else if (IMAGE_EXT.test(lower) || file.type.startsWith("image/")) {
            if (mode === "off") throw new Error("per leggere le immagini serve l'OCR (attivalo)");
            send({ type: "progress", file: file.name, page: 0, total: 1, ocr: true });
            ({ text, pages, ocrPages } = await extractImage(await file.arrayBuffer()));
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
      controller.close();
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}
