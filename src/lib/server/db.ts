import "server-only";
import { promises as fs } from "fs";
import path from "path";
import type { Database } from "../types";
import { DEFAULT_PREFS, DEFAULT_SETTINGS } from "../types";
import { seedSubjects } from "../seed";
import { SUMMARY_FILE_NAME, summaryMarkdown } from "../summary";

// Persistenza su file JSON locale (data/db.json) con scrittura atomica.

const DATA_DIR = path.join(process.cwd(), "data");
const DB_FILE = path.join(DATA_DIR, "db.json");
const BACKUP_FILE = path.join(DATA_DIR, "db.backup.json");
export const SUMMARY_FILE = path.join(DATA_DIR, SUMMARY_FILE_NAME);

function initialDb(): Database {
  return { version: 1, subjects: seedSubjects(), settings: { ...DEFAULT_SETTINGS }, prefs: { ...DEFAULT_PREFS }, languages: [] };
}

export async function readDb(): Promise<Database> {
  try {
    const raw = await fs.readFile(DB_FILE, "utf8");
    const parsed = JSON.parse(raw) as Database;
    return {
      version: 1,
      subjects: Array.isArray(parsed.subjects) ? parsed.subjects : [],
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
      prefs: { ...DEFAULT_PREFS, ...(parsed.prefs ?? {}) },
      languages: Array.isArray(parsed.languages) ? parsed.languages : [],
    };
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      const db = initialDb();
      await writeDb(db);
      return db;
    }
    throw err;
  }
}

let writing: Promise<void> = Promise.resolve();

export function writeDb(db: Database): Promise<void> {
  // Serializza le scritture per evitare race condition tra salvataggi ravvicinati.
  writing = writing.then(async () => {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const tmp = DB_FILE + ".tmp";
    await fs.writeFile(tmp, JSON.stringify(db, null, 2), "utf8");
    try {
      await fs.copyFile(DB_FILE, BACKUP_FILE);
    } catch {
      /* primo salvataggio: nessun backup da fare */
    }
    await fs.rename(tmp, DB_FILE);
    // Il "riassunto a parole mie" su disco resta sempre allineato ai dati.
    // Si riscrive solo se cambia, e un errore qui non deve far fallire il salvataggio.
    try {
      const md = summaryMarkdown(db.subjects);
      const old = await fs.readFile(SUMMARY_FILE, "utf8").catch(() => "");
      const strip = (t: string) => t.replace(/Aggiornato il [^._]*\./, "");
      if (strip(old) !== strip(md)) await fs.writeFile(SUMMARY_FILE, md, "utf8");
    } catch {
      /* file non scrivibile (es. aperto in un altro programma): riprova al prossimo salvataggio */
    }
  });
  return writing;
}
