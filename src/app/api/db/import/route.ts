import { NextResponse } from "next/server";
import { readJson } from "@/lib/server/body";
import { publicDb, updateDb } from "@/lib/server/db";
import { databaseError, MAX_DB_BYTES } from "@/lib/server/dbSchema";
import { mergeImportedSettings } from "@/lib/server/settingsRules";
import type { Database } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * Importa un backup. Un file ricevuto da altri non è fidato: API key, comando CLI e
 * URL del server locale che contiene vengono ignorati, restano quelli attuali.
 */
export async function POST(req: Request) {
  const body = await readJson(req, MAX_DB_BYTES);
  if (body.tooLarge) return NextResponse.json({ error: "file troppo grande (max 50 MB)" }, { status: 413 });
  if (body.value === undefined) return NextResponse.json({ error: "il file non è un JSON valido" }, { status: 400 });
  const invalid = databaseError(body.value);
  if (invalid) return NextResponse.json({ error: invalid }, { status: 400 });

  const data = body.value as Partial<Database> & Pick<Database, "subjects">;
  try {
    const saved = await updateDb((current) => ({
      version: 1,
      subjects: data.subjects,
      settings: mergeImportedSettings(data.settings, current.settings).settings,
      prefs: { ...current.prefs, ...(data.prefs ?? {}) },
      languages: data.languages ?? current.languages,
    }));
    return NextResponse.json(publicDb(saved));
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}
