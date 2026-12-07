// Estrazione robusta di JSON dalle risposte LLM (i modelli locali spesso
// aggiungono testo, blocchi ```json o virgole finali).

function findBalanced(text: string, open: "{" | "["): string | null {
  const close = open === "{" ? "}" : "]";
  const start = text.indexOf(open);
  if (start === -1) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === open) depth++;
    else if (ch === close) {
      depth--;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}

function lenientFix(s: string): string {
  return s
    .replace(/,\s*([}\]])/g, "$1") // virgole finali
    .replace(/[\u201C\u201D]/g, '"') // virgolette tipografiche come delimitatori
    .replace(/\t/g, "  ");
}

/** Escapa i caratteri di controllo letterali (newline) dentro le stringhe JSON. */
function escapeControlCharsInStrings(s: string): string {
  let out = "";
  let inString = false;
  let escaped = false;
  for (const ch of s) {
    if (inString) {
      if (escaped) {
        escaped = false;
        out += ch;
      } else if (ch === "\\") {
        escaped = true;
        out += ch;
      } else if (ch === '"') {
        inString = false;
        out += ch;
      } else if (ch === "\n") out += "\\n";
      else if (ch === "\r") out += "";
      else out += ch;
    } else {
      if (ch === '"') inString = true;
      out += ch;
    }
  }
  return out;
}

export function extractJson(raw: string): unknown {
  const text = raw.replace(/<think>[\s\S]*?<\/think>/g, "");
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  // Gli oggetti hanno la precedenza: un array annidato non deve "vincere" sull'oggetto che lo contiene.
  const candidates = [fenced?.[1], findBalanced(fenced?.[1] ?? "", "{"), findBalanced(text, "{"), text, findBalanced(text, "[")].filter(
    (c): c is string => !!c && c.trim().length > 0,
  );
  let lastErr: unknown;
  for (const c of candidates) {
    for (const variant of [c, escapeControlCharsInStrings(c), lenientFix(escapeControlCharsInStrings(c))]) {
      try {
        return JSON.parse(variant);
      } catch (err) {
        lastErr = err;
      }
    }
  }
  throw new Error(`Risposta AI non in formato JSON valido (${(lastErr as Error)?.message ?? "nessun JSON trovato"})`);
}
