// Verifica delle regole di sicurezza (npm test): impostazioni, import, accesso alle rotte, code.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import os from "node:os";
import path from "node:path";
import test, { after } from "node:test";

registerHooks({
  resolve(specifier, context, next) {
    const local = specifier.startsWith(".") && !/\.[a-z]+$/.test(specifier);
    return next(local ? `${specifier}.ts` : specifier, context);
  },
});

const { DEFAULT_SERVER_SETTINGS, mergeClientSettings, mergeImportedSettings, parseAllowedHosts, publicSettings, safeLocalUrl, sanitizeSettings } =
  await import("../src/lib/server/settingsRules.ts");
const { databaseError } = await import("../src/lib/server/dbSchema.ts");
const { checkRequest } = await import("../src/lib/server/requestGuard.ts");
const { BusyError, Limiter } = await import("../src/lib/server/queue.ts");
const { seedSubjects } = await import("../src/lib/seed.ts");

const dir = mkdtempSync(path.join(os.tmpdir(), "studio-hub-test-"));
after(() => rmSync(dir, { recursive: true, force: true }));
const file = (...parts) => {
  const p = path.join(dir, ...parts);
  mkdirSync(path.dirname(p), { recursive: true });
  writeFileSync(p, "");
  return p;
};

const current = { ...DEFAULT_SERVER_SETTINGS, anthropicApiKey: "sk-salvata", claudeCodePath: file("attuale", "claude.exe"), localBaseUrl: "http://localhost:11434/v1" };
const claudePath = (value) => sanitizeSettings({ claudeCodePath: value }, []);

test("claudeCodePath: comandi malevoli tornano a \"claude\" con un avviso", () => {
  const bad = [
    "x & calc",
    "calc",
    "calc.exe",
    "C:\\Windows\\System32\\cmd.exe",
    "claude & calc",
    "claude\ncalc",
    "claude.cmd",
    ".\\claude.exe",
    "..\\claude.exe",
    "\\\\evil.com\\share\\claude.exe",
    "//evil.com/share/claude.exe",
    "\\\\?\\C:\\claude.exe",
    path.join(dir, "manca", "claude.exe"),
    dir,
    file("altro", "calc.exe"),
    file("a&b", "claude.cmd"),
    file("a%PATH%b", "claude.cmd"),
    42,
    { path: "claude" },
  ];
  for (const value of bad) {
    const r = claudePath(value);
    assert.equal(r.settings.claudeCodePath, "claude", `accettato: ${JSON.stringify(value)}`);
    assert.equal(r.warnings.length, 1, `nessun avviso: ${JSON.stringify(value)}`);
  }
});

test("claudeCodePath: \"claude\" e i percorsi validi sono accettati", () => {
  for (const value of ["claude", file("ok", "claude.exe"), file("Program Files (x86)", "claude.cmd"), file("npm", "claude")]) {
    assert.deepEqual(claudePath(value).warnings, []);
    assert.equal(claudePath(value).settings.claudeCodePath, value);
  }
});

test("localBaseUrl: solo questo PC, salvo host autorizzati in .env.local", () => {
  for (const url of [
    "http://192.168.1.1",
    "http://evil.com",
    "http://localhost.evil.com/v1",
    "http://localhost@evil.com/v1",
    "http://169.254.169.254/latest",
    "http://0.0.0.0:1234",
    "file:///C:/Windows/win.ini",
    "javascript:alert(1)",
    "non un url",
  ]) {
    const r = sanitizeSettings({ localBaseUrl: url }, []);
    assert.equal(r.settings.localBaseUrl, DEFAULT_SERVER_SETTINGS.localBaseUrl, url);
    assert.equal(r.warnings.length, 1, url);
  }
  for (const url of ["http://localhost:1234/v1", "http://127.0.0.1:8080/v1", "http://[::1]:11434/v1", "https://localhost:8443/v1"]) {
    assert.equal(safeLocalUrl(url), url);
  }
  assert.equal(safeLocalUrl("http://localhost:1234/v1/"), "http://localhost:1234/v1");

  const allowed = parseAllowedHosts(" 192.168.1.50:1234, PC-Studio:11434 ,*, evil.com");
  assert.deepEqual(allowed, ["192.168.1.50:1234", "pc-studio:11434"]);
  assert.equal(safeLocalUrl("http://192.168.1.50:1234/v1", allowed), "http://192.168.1.50:1234/v1");
  assert.equal(safeLocalUrl("http://192.168.1.50:22/v1", allowed), null);
  assert.equal(safeLocalUrl("http://192.168.1.51:1234/v1", allowed), null);
});

test("altri campi: provider, nomi dei modelli e numeri entro i limiti", () => {
  const r = sanitizeSettings(
    { provider: "shell", claudeCodeModel: "--mcp-config x", anthropicModel: 'a" & calc', temperature: 99, maxTokens: 1e9, maxContextChars: "tanti" },
    [],
  );
  assert.equal(r.settings.provider, "local");
  assert.equal(r.settings.claudeCodeModel, "sonnet");
  assert.equal(r.settings.anthropicModel, DEFAULT_SERVER_SETTINGS.anthropicModel);
  assert.equal(r.settings.temperature, 1);
  assert.equal(r.settings.maxTokens, 64_000);
  assert.equal(r.settings.maxContextChars, DEFAULT_SERVER_SETTINGS.maxContextChars);
  assert.deepEqual(sanitizeSettings(DEFAULT_SERVER_SETTINGS, []), { settings: DEFAULT_SERVER_SETTINGS, warnings: [] });
  for (const junk of [null, undefined, "x", []]) assert.deepEqual(sanitizeSettings(junk, []).settings, DEFAULT_SERVER_SETTINGS);
});

test("import: chiave, comando CLI e URL del file vengono ignorati", () => {
  const other = file("backup", "claude.exe");
  const { settings } = mergeImportedSettings(
    { provider: "anthropic", temperature: 0.9, anthropicApiKey: "sk-altrui", claudeCodePath: other, localBaseUrl: "http://localhost:9999/v1" },
    current,
    [],
  );
  assert.equal(settings.anthropicApiKey, "sk-salvata");
  assert.equal(settings.claudeCodePath, current.claudeCodePath);
  assert.equal(settings.localBaseUrl, "http://localhost:11434/v1");
  assert.equal(settings.provider, "anthropic");
  assert.equal(settings.temperature, 0.9);
  assert.deepEqual(mergeImportedSettings(undefined, current, []).settings, current);
});

test("API key: l'autosave non la cancella e il browser non la riceve", () => {
  const visible = publicSettings(current);
  assert.equal("anthropicApiKey" in visible, false);
  assert.equal(visible.hasAnthropicKey, true);
  assert.equal(mergeClientSettings(visible, current, []).settings.anthropicApiKey, "sk-salvata");
  assert.equal(mergeClientSettings({ ...visible, anthropicApiKey: "" }, current, []).settings.anthropicApiKey, "sk-salvata");
  assert.equal(mergeClientSettings({ ...visible, anthropicApiKey: "sk-nuova" }, current, []).settings.anthropicApiKey, "sk-nuova");
  assert.equal(mergeClientSettings({ ...visible, anthropicApiKey: null }, current, []).settings.anthropicApiKey, "");
});

test("struttura del database: le materie demo passano, i dati rotti no", () => {
  assert.equal(databaseError({ subjects: seedSubjects(), settings: {}, languages: [] }), null);
  assert.equal(databaseError({ subjects: [], campoFuturo: 1 }), null);
  for (const bad of [null, [], {}, { subjects: "x" }, { subjects: [{ id: 1 }] }, { subjects: [], languages: {} }, { subjects: [], prefs: { restWeekdays: "lun" } }]) {
    assert.match(databaseError(bad), /non valida/);
  }
});

const guard = (method, headers, pathname = "/api/db", port = "3000") =>
  checkRequest({ method, pathname, port, headers: new Headers({ host: `localhost:${port}`, ...headers }) })?.status ?? 200;
const json = { "content-type": "application/json" };

test("rotte: Host e Origin estranei sono rifiutati", () => {
  assert.equal(guard("GET", {}), 200);
  assert.equal(guard("GET", { host: "127.0.0.1:3000" }), 200);
  assert.equal(guard("GET", { host: "[::1]:3000" }), 200);
  for (const host of ["evil.com", "evil.com:3000", "localhost", "localhost:3001", "localhost:3000.evil.com", "192.168.1.5:3000"]) {
    assert.equal(guard("GET", { host }), 403, host);
  }
  assert.equal(guard("PUT", { ...json, origin: "http://localhost:3000" }), 200);
  assert.equal(guard("PUT", { ...json, origin: "http://127.0.0.1:3000" }), 200);
  for (const origin of ["http://evil.com", "null", "", "https://localhost:3000", "http://localhost:5173"]) {
    assert.equal(guard("POST", { ...json, origin }), 403, origin);
  }
});

test("rotte: senza Origin decide Sec-Fetch-Site, poi Content-Type e dimensione", () => {
  assert.equal(guard("POST", json), 200);
  assert.equal(guard("POST", { ...json, "sec-fetch-site": "same-origin" }), 200);
  assert.equal(guard("POST", { ...json, "sec-fetch-site": "none" }), 200);
  assert.equal(guard("POST", { ...json, "sec-fetch-site": "cross-site" }), 403);
  assert.equal(guard("POST", { ...json, "sec-fetch-site": "same-site" }), 403);
  assert.equal(guard("POST", { "content-type": "text/plain" }), 415);
  assert.equal(guard("POST", {}), 415);
  assert.equal(guard("POST", { "content-type": "application/json; charset=utf-8" }), 200);
  const form = { "content-type": "multipart/form-data; boundary=x" };
  assert.equal(guard("POST", form), 415);
  assert.equal(guard("POST", form, "/api/extract"), 200);
  assert.equal(guard("POST", { ...form, "content-length": String(300 * 1024 * 1024) }, "/api/extract"), 413);
  assert.equal(guard("PUT", { ...json, "content-length": String(51 * 1024 * 1024) }), 413);
});

test("coda: mai più lavori insieme del massimo, e rifiuto quando è piena", async () => {
  const limiter = new Limiter(2, 2);
  let running = 0;
  let peak = 0;
  const job = async () => {
    peak = Math.max(peak, ++running);
    await new Promise((r) => setTimeout(r, 10));
    running--;
  };
  const jobs = [limiter.run(job), limiter.run(job), limiter.run(job), limiter.run(job)];
  await assert.rejects(limiter.run(job), BusyError);
  await Promise.all(jobs);
  assert.equal(peak, 2);

  // Un lavoro fallito o annullato in coda libera comunque il posto
  const one = new Limiter(1, 5);
  const ctrl = new AbortController();
  const failing = assert.rejects(one.run(() => Promise.reject(new Error("errore"))));
  const aborted = assert.rejects(one.run(job, ctrl.signal), /annullata/);
  ctrl.abort();
  await Promise.all([failing, aborted]);
  assert.equal(await one.run(async () => "ok"), "ok");
});
