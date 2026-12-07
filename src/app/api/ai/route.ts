import { NextResponse } from "next/server";
import { AIError, chat, resolveSettings, type ChatMessage } from "@/lib/server/llm";
import type { AISettings } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 600;

interface Body {
  settings?: Partial<AISettings>;
  messages?: ChatMessage[];
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as Body | null;
  if (!body?.messages?.length) {
    return NextResponse.json({ error: "messages mancante", code: "config" }, { status: 400 });
  }
  const settings = resolveSettings(body.settings);
  try {
    const text = await chat(settings, body.messages);
    return NextResponse.json({ text });
  } catch (err) {
    if (err instanceof AIError) {
      const status = err.code === "offline" || err.code === "disabled" ? 503 : err.code === "timeout" ? 504 : 502;
      return NextResponse.json({ error: err.message, code: err.code }, { status });
    }
    return NextResponse.json({ error: (err as Error).message, code: "upstream" }, { status: 500 });
  }
}
