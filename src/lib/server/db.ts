import "server-only";
import { promises as fs } from "fs";
import path from "path";
import type { Database, ServerDatabase } from "../types";
import { DEFAULT_PREFS } from "../types";
import { seedSubjects } from "../seed";
import { SUMMARY_FILE_NAME, summaryMarkdown } from "../summary";
import { DEFAULT_SERVER_SETTINGS, publicSettings, sanitizeSettings } from "./settingsRules";

// Persistenza su file JSON locale (data/db.json) con scrittura atomica.

const DATA_DIR = path.join(process.cwd(), "data");
const DB_FILE = path.join(DATA_DIR, "db.json");
const BACKUP_FILE = path.join(DATA_DIR, "db.backup.json");
export const SUMMARY_FILE = path.join(DATA_DIR, SUMMARY_FILE_NAME);

function initialDb(): ServerDatabase {
  return {
    version: 1,
    subjects: seedSubjects(),
    settings: { ...DEFAULT_SERVER_SETTINGS },
    prefs: { ...DEFAULT_PREFS },
    languages: [],
  };
}

/** Legge db.json; null se non esiste ancora. Le impostazioni escono sempre validate. */
async function loadFile(): Promise<ServerDatabase | null> {
  let raw: string;
  try {
    raw = await fs.readFile(DB_FILE, "utf8");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw err;
  }
  const parsed = JSON.parse(raw) as Partial<ServerDatabase>;
  return {
    version: 1,
    subjects: Array.isArray(parsed.subjects) ? parsed.subjects : [],
    settings: sanitizeSettings(parsed.settings).settings,
    prefs: { ...DEFAULT_PREFS, ...(parsed.prefs ?? {}) },
    languages: Array.isArray(parsed.languages) ? parsed.languages : [],
  };
}

/** Copia db.json nel backup. Una chiave cancellata o sostituita non deve sopravvivere nella copia. */
async function backupFile(newKey: string) {
  try {
    let raw = await fs.readFile(DB_FILE, "utf8");
    const old = JSON.parse(raw) as Partial<ServerDatabase>;
    const oldKey = old.settings?.anthropicApiKey;
    if (old.settings && oldKey && oldKey !== newKey) {
      old.settings.anthropicApiKey = "";
      raw = JSON.stringify(old, null, 2);
    }
    await fs.writeFile(BACKUP_FILE, raw, "utf8");
  } catch {
    /* primo salvataggio o file illeggibile: resta il backup che c'è */
  }
}

async function saveFile(db: ServerDatabase): Promise<void> {
  const safe: ServerDatabase = { ...db, settings: sanitizeSettings(db.settings).settings };
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmp = DB_FILE + ".tmp";
  await fs.writeFile(tmp, JSON.stringify(safe, null, 2), "utf8");
  await backupFile(safe.settings.anthropicApiKey);
  await fs.rename(tmp, DB_FILE);
  // Il "riassunto a parole mie" su disco resta sempre allineato ai dati.
  // Si riscrive solo se cambia, e un errore qui non deve far fallire il salvataggio.
  try {
    const md = summaryMarkdown(safe.subjects);
    const old = await fs.readFile(SUMMARY_FILE, "utf8").catch(() => "");
    const strip = (t: string) => t.replace(/Aggiornato il [^._]*\./, "");
    if (strip(old) !== strip(md)) await fs.writeFile(SUMMARY_FILE, md, "utf8");
  } catch {
    /* file non scrivibile (es. aperto in un altro programma): riprova al prossimo salvataggio */
  }
}

let queue: Promise<unknown> = Promise.resolve();

/** Serializza le scritture; un salvataggio fallito non blocca quelli successivi. */
function enqueue<T>(job: () => Promise<T>): Promise<T> {
  const run = queue.then(job);
  queue = run.catch(() => {});
  return run;
}

export async function readDb(): Promise<ServerDatabase> {
  return (
    (await loadFile()) ??
    enqueue(async () => {
      const existing = await loadFile();
      if (existing) return existing;
      const db = initialDb();
      await saveFile(db);
      return db;
    })
  );
}

/** Legge, modifica e salva in un unico passo: due salvataggi ravvicinati non si perdono dati a vicenda. */
export function updateDb(fn: (current: ServerDatabase) => ServerDatabase): Promise<ServerDatabase> {
  return enqueue(async () => {
    const next = fn((await loadFile()) ?? initialDb());
    await saveFile(next);
    return next;
  });
}

/** Versione del database per il browser, senza API key. */
export function publicDb(db: ServerDatabase): Database {
  return { ...db, settings: publicSettings(db.settings) };
}
