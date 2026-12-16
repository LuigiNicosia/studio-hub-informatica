import { NextResponse } from "next/server";
import { readJson } from "@/lib/server/body";
import { publicDb, readDb, updateDb } from "@/lib/server/db";
import { databaseError, MAX_DB_BYTES } from "@/lib/server/dbSchema";
import { mergeClientSettings, publicSettings } from "@/lib/server/settingsRules";
import { DEFAULT_PREFS, type Database } from "@/lib/types";

export const dynamic = "force-dynamic";

/** Il database senza API key: al suo posto c'è `hasAnthropicKey`. */
export async function GET() {
  try {
    return NextResponse.json(publicDb(await readDb()));
  } catch (err) {
    return NextResponse.json({ error: `Lettura database fallita: ${(err as Error).message}` }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  const body = await readJson(req, MAX_DB_BYTES);
  if (body.tooLarge) return NextResponse.json({ error: "Dati troppo grandi (max 50 MB)" }, { status: 413 });
  if (body.value === undefined) return NextResponse.json({ error: "JSON non valido" }, { status: 400 });
  const invalid = databaseError(body.value);
  if (invalid) return NextResponse.json({ error: invalid }, { status: 400 });

  const data = body.value as Database;
  if (!data.settings) return NextResponse.json({ error: "Struttura database non valida (manca settings)" }, { status: 400 });
  let warnings: string[] = [];
  try {
    const saved = await updateDb((current) => {
      const checked = mergeClientSettings(data.settings, current.settings);
      warnings = checked.warnings;
      return {
        version: 1,
        subjects: data.subjects,
        settings: checked.settings,
        prefs: { ...DEFAULT_PREFS, ...(data.prefs ?? {}) },
        // Un client vecchio (scheda aperta prima dell'aggiornamento) non manda i
        // linguaggi: in quel caso si conservano quelli già salvati.
        languages: data.languages ?? current.languages,
      };
    });
    return NextResponse.json({ ok: true, warnings, settings: publicSettings(saved.settings) });
  } catch (err) {
    return NextResponse.json({ error: `Salvataggio fallito: ${(err as Error).message}` }, { status: 500 });
  }
}

/** Usato da navigator.sendBeacon alla chiusura della pagina. */
export const POST = PUT;
