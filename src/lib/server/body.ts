export type JsonBody = { tooLarge: true } | { tooLarge: false; value: unknown };

/**
 * Legge un corpo JSON senza superare `maxBytes`, anche se Content-Length manca o mente.
 * `value` undefined = JSON non valido.
 */
export async function readJson(req: Request, maxBytes: number): Promise<JsonBody> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = req.body?.getReader();
  while (reader) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel().catch(() => {});
      return { tooLarge: true };
    }
    chunks.push(value);
  }
  try {
    return { tooLarge: false, value: JSON.parse(Buffer.concat(chunks).toString("utf8")) };
  } catch {
    return { tooLarge: false, value: undefined };
  }
}
