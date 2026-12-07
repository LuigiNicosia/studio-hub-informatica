import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const MAX_FILE_BYTES = 25 * 1024 * 1024;
const MAX_CHARS_PER_FILE = 200_000;

async function pdfToText(buf: ArrayBuffer): Promise<string> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(buf));
  const { text } = await extractText(pdf, { mergePages: false });
  return (Array.isArray(text) ? text : [text])
    .map((page, i) => `[Pagina ${i + 1}]\n${page}`)
    .join("\n\n");
}

export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Richiesta multipart non valida" }, { status: 400 });

  const files = form.getAll("files").filter((f): f is File => f instanceof File);
  const results: { name: string; text: string; error?: string }[] = [];

  for (const file of files) {
    try {
      if (file.size > MAX_FILE_BYTES) throw new Error("file troppo grande (max 25 MB)");
      const lower = file.name.toLowerCase();
      let text: string;
      if (lower.endsWith(".pdf") || file.type === "application/pdf") {
        text = await pdfToText(await file.arrayBuffer());
      } else if (/\.(md|markdown|txt|text|csv|json|c|h|cpp|py|java|js|ts|sql|rs)$/.test(lower) || file.type.startsWith("text/")) {
        text = await file.text();
      } else {
        throw new Error("formato non supportato (usa PDF, MD o TXT)");
      }
      text = text.replace(/\u0000/g, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
      if (!text) throw new Error("nessun testo estraibile (PDF scansionato?)");
      results.push({ name: file.name, text: text.slice(0, MAX_CHARS_PER_FILE) });
    } catch (err) {
      results.push({ name: file.name, text: "", error: (err as Error).message });
    }
  }
  return NextResponse.json({ files: results });
}
