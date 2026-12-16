const MB = 1024 * 1024;
const BODY_LIMITS: Record<string, number> = { "/api/db": 50 * MB, "/api/db/import": 50 * MB, "/api/extract": 205 * MB };
const DEFAULT_BODY_LIMIT = 10 * MB;

export interface Denied {
  status: 403 | 413 | 415;
  error: string;
}

export function checkRequest(req: { method: string; pathname: string; headers: Headers; port: string }): Denied | null {
  const { method, headers, port } = req;
  const pathname = req.pathname.replace(/\/+$/, "");

  const host = (headers.get("host") ?? "").toLowerCase();
  if (![`localhost:${port}`, `127.0.0.1:${port}`, `[::1]:${port}`].includes(host)) {
    return { status: 403, error: "Host non ammesso: Studio Hub risponde solo su localhost." };
  }
  if (method === "GET" || method === "HEAD") return null;

  const origin = headers.get("origin");
  if (origin !== null) {
    if (origin !== `http://localhost:${port}` && origin !== `http://127.0.0.1:${port}`) {
      return { status: 403, error: "Origine non ammessa." };
    }
  } else {
    const site = headers.get("sec-fetch-site");
    if (site !== null && site !== "same-origin" && site !== "none") return { status: 403, error: "Origine non ammessa." };
  }

  const type = (headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  const expected = pathname === "/api/extract" ? "multipart/form-data" : "application/json";
  if (type !== expected) return { status: 415, error: `Content-Type non ammesso: serve ${expected}.` };

  const limit = BODY_LIMITS[pathname] ?? DEFAULT_BODY_LIMIT;
  if (Number(headers.get("content-length") ?? 0) > limit) {
    return { status: 413, error: `Richiesta troppo grande (max ${Math.floor(limit / MB)} MB).` };
  }
  return null;
}
