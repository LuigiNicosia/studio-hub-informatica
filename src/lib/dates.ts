// Date "di calendario" in formato YYYY-MM-DD, sempre nel fuso orario locale
// (toISOString userebbe UTC e sposterebbe il giorno vicino alla mezzanotte).

export function toDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function todayStr(): string {
  return toDateStr(new Date());
}

export function parseDateStr(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(s: string, n: number): string {
  const d = parseDateStr(s);
  d.setDate(d.getDate() + n);
  return toDateStr(d);
}

/** Giorni da a → b (b - a). */
export function diffDays(a: string, b: string): number {
  return Math.round((parseDateStr(b).getTime() - parseDateStr(a).getTime()) / 86_400_000);
}

export function weekday(s: string): number {
  return parseDateStr(s).getDay();
}

const WEEKDAYS = ["dom", "lun", "mar", "mer", "gio", "ven", "sab"];
export const WEEKDAY_NAMES = ["Domenica", "Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì", "Sabato"];

export function formatDay(s: string, today = todayStr()): string {
  const delta = diffDays(today, s);
  if (delta === 0) return "Oggi";
  if (delta === 1) return "Domani";
  const d = parseDateStr(s);
  return `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${d.toLocaleDateString("it-IT", { month: "short" })}`;
}
