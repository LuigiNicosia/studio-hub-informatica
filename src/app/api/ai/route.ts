import { NextResponse } from "next/server";
import { z } from "zod";
import { readJson } from "@/lib/server/body";
import { AIError, chat, loadAISettings } from "@/lib/server/llm";
import { BusyError, Limiter } from "@/lib/server/queue";
import type { AIProvider } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 600;

const MAX_BODY_BYTES = 10 * 1024 * 1024;

// `settings` nel corpo, se c'è, viene ignorato: contano solo db.json e .env.local.
const BodySchema = z.object({
  messages: z
    .array(z.object({ role: z.enum(["system", "user", "assistant"]), content: z.string() }))
    .min(1)
    .max(200),
});

// Al massimo 2 chiamate insieme per provider; le altre aspettano il proprio turno.
const limiters = new Map<AIProvider, Limiter>();
function limiterFor(provider: AIProvider): Limiter {
  let l = limiters.get(provider);
  if (!l) limiters.set(provider, (l = new Limiter(2, 20)));
  return l;
}

export async function POST(req: Request) {
  const raw = await readJson(req, MAX_BODY_BYTES);
  if (raw.tooLarge) return NextResponse.json({ error: "Richiesta troppo grande", code: "config" }, { status: 413 });
  const body = BodySchema.safeParse(raw.value);
  if (!body.success) return NextResponse.json({ error: "messages mancante o non valido", code: "config" }, { status: 400 });
  try {
    const settings = await loadAISettings();
    const text = await limiterFor(settings.provider).run(() => chat(settings, body.data.messages), req.signal);
    return NextResponse.json({ text });
  } catch (err) {
    if (err instanceof BusyError) return NextResponse.json({ error: err.message, code: "busy" }, { status: 429 });
    if (err instanceof AIError) {
      const status = err.code === "offline" || err.code === "disabled" ? 503 : err.code === "timeout" ? 504 : 502;
      return NextResponse.json({ error: err.message, code: err.code }, { status });
    }
    return NextResponse.json({ error: (err as Error).message, code: "upstream" }, { status: 500 });
  }
}
