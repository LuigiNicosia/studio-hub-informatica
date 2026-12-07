import { NextResponse } from "next/server";
import { readDb, writeDb } from "@/lib/server/db";
import { DEFAULT_PREFS, type Database } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(await readDb());
  } catch (err) {
    return NextResponse.json({ error: `Lettura database fallita: ${(err as Error).message}` }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  let body: Database;
  try {
    body = (await req.json()) as Database;
  } catch {
    return NextResponse.json({ error: "JSON non valido" }, { status: 400 });
  }
  if (!body || !Array.isArray(body.subjects) || typeof body.settings !== "object") {
    return NextResponse.json({ error: "Struttura database non valida" }, { status: 400 });
  }
  // Un client vecchio (scheda aperta prima dell'aggiornamento) non manda i
  // linguaggi: in quel caso si conservano quelli già salvati.
  const languages = Array.isArray(body.languages) ? body.languages : (await readDb()).languages;
  await writeDb({
    version: 1,
    subjects: body.subjects,
    settings: body.settings,
    prefs: { ...DEFAULT_PREFS, ...(body.prefs ?? {}) },
    languages,
  });
  return NextResponse.json({ ok: true });
}

/** Usato da navigator.sendBeacon alla chiusura della pagina. */
export const POST = PUT;
