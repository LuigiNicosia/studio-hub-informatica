import { NextResponse } from "next/server";
import { checkStatus, loadAISettings } from "@/lib/server/llm";

export const dynamic = "force-dynamic";

/** Il corpo della richiesta è ignorato: le impostazioni vengono solo da db.json e .env.local. */
export async function POST() {
  try {
    return NextResponse.json(await checkStatus(await loadAISettings()));
  } catch (err) {
    return NextResponse.json({ online: false, message: `Impossibile leggere le impostazioni: ${(err as Error).message}` }, { status: 500 });
  }
}
