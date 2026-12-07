import { NextResponse } from "next/server";
import { checkStatus, resolveSettings } from "@/lib/server/llm";
import type { AISettings } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { settings?: Partial<AISettings> };
  const status = await checkStatus(resolveSettings(body.settings));
  return NextResponse.json(status);
}
