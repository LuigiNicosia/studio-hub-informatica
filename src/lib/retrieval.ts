import type { Material } from "./types";

// Recupero "leggero" dei passaggi più rilevanti dei materiali caricati,
// senza embeddings: chunking + punteggio per sovrapposizione di parole chiave
// (con un bonus per testi d'esame e programma del corso).

const STOPWORDS = new Set(
  (
    "il lo la i gli le un uno una di a da in con su per tra fra e ed o od ma se che chi cui non più " +
    "del dello della dei degli delle al allo alla ai agli alle dal dallo dalla dai dagli dalle nel nello " +
    "nella nei negli nelle sul sullo sulla sui sugli sulle è sono come anche questo questa quello quella " +
    "the of and or to in on for with is are be by an as at it this that from"
  ).split(/\s+/),
);

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z0-9_+#]+/)
    .filter((t) => t.length > 2 && !STOPWORDS.has(t));
}

interface Chunk {
  material: Material;
  text: string;
  index: number;
}

const SLIDE_MARKER = /(?=^\[Slide \d+[^\]\n]*\]$)/m;

/** Divide il testo in slide usando le intestazioni "[Slide N]" (se presenti). */
export function splitSlides(text: string): string[] {
  if (!/^\[Slide \d+/m.test(text)) return [];
  return text
    .split(SLIDE_MARKER)
    .map((s) => s.trim())
    .filter(Boolean);
}

function chunkText(text: string, size = 1400, overlap = 200): string[] {
  // Materiali a slide: si raggruppano slide consecutive senza mai spezzarne una,
  // così ogni pezzo passato all'AI contiene slide intere con il loro numero.
  const slides = splitSlides(text);
  if (slides.length) {
    const out: string[] = [];
    let current = "";
    for (const slide of slides) {
      if (slide.length > size * 2) {
        if (current) out.push(current);
        current = "";
        out.push(...chunkPlain(slide, size, overlap));
      } else if (current && current.length + slide.length > size) {
        out.push(current);
        current = slide;
      } else {
        current = current ? `${current}\n\n${slide}` : slide;
      }
    }
    if (current) out.push(current);
    return out;
  }
  return chunkPlain(text, size, overlap);
}

function chunkPlain(text: string, size: number, overlap: number): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < text.length) {
    out.push(text.slice(i, i + size));
    if (i + size >= text.length) break;
    i += size - overlap;
  }
  return out;
}

const KIND_BONUS: Record<Material["kind"], number> = {
  "past-exam": 1.5,
  syllabus: 1.3,
  notes: 1.1,
  material: 1,
};

/**
 * Restituisce un estratto dei materiali pertinenti alla query, entro maxChars.
 * Se la query è vuota restituisce un campione bilanciato di tutti i materiali.
 */
export function selectRelevantContext(
  materials: Material[],
  query: string,
  maxChars: number,
): string {
  if (!materials.length || maxChars <= 0) return "";
  const chunks: Chunk[] = materials.flatMap((m) =>
    chunkText(m.text).map((text, index) => ({ material: m, text, index })),
  );
  const qTokens = new Set(tokenize(query));

  const scored = chunks.map((c) => {
    if (qTokens.size === 0) return { c, score: 1 / (1 + c.index) };
    const tokens = tokenize(c.text);
    let hits = 0;
    for (const t of tokens) if (qTokens.has(t)) hits++;
    const density = tokens.length ? hits / Math.sqrt(tokens.length) : 0;
    return { c, score: density * KIND_BONUS[c.material.kind] };
  });

  scored.sort((a, b) => b.score - a.score);
  const picked: Chunk[] = [];
  let used = 0;
  for (const { c, score } of scored) {
    if (qTokens.size > 0 && score === 0) break;
    if (used + c.text.length > maxChars) continue;
    picked.push(c);
    used += c.text.length;
  }
  return picked
    .map((c) => `--- [${c.material.name}] ---\n${c.text.trim()}`)
    .join("\n\n");
}

/** Similarità grezza (0..1) tra risposta e riferimento: usata come fallback offline. */
export function keywordSimilarity(answer: string, reference: string): number {
  const ref = new Set(tokenize(reference));
  if (ref.size === 0) return 0;
  const ans = new Set(tokenize(answer));
  let hit = 0;
  for (const t of ref) if (ans.has(t)) hit++;
  return hit / ref.size;
}
