// Dashboard: pure metric helpers (no I/O; unit-tested).

export type Range = { from: string; to: string }; // inclusive Riyadh dates YYYY-MM-DD

const RIYADH_MS = 3 * 3600_000;
/** Riyadh calendar date of an instant. */
export const riyadhDate = (iso: string | Date) => new Date(new Date(iso).getTime() + RIYADH_MS).toISOString().slice(0, 10);

/** Parses ?from=&to= ; defaults to 1 Jan of this year → today. Swaps an inverted range. */
export function parseRange(from: string | undefined, to: string | undefined, today: string): Range {
  const ok = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) ? s : undefined);
  let f = ok(from) ?? `${today.slice(0, 4)}-01-01`;
  let t = ok(to) ?? today;
  if (f > t) [f, t] = [t, f];
  return { from: f, to: t };
}

export const inRange = (date: string | null | undefined, r: Range) => Boolean(date) && date! >= r.from && date! <= r.to;

/** Instant bounds of a Riyadh-date range, for database filters. */
export function rangeInstants(r: Range): { start: string; end: string } {
  return {
    start: new Date(`${r.from}T00:00:00+03:00`).toISOString(),
    end: new Date(new Date(`${r.to}T00:00:00+03:00`).getTime() + 86400_000).toISOString(),
  };
}

/** YYYY-MM keys from the range's first month to its last (max 36). */
export function monthsOf(r: Range): string[] {
  const out: string[] = [];
  let y = Number(r.from.slice(0, 4));
  let m = Number(r.from.slice(5, 7));
  const end = r.to.slice(0, 7);
  while (out.length < 36) {
    const key = `${y}-${String(m).padStart(2, "0")}`;
    out.push(key);
    if (key >= end) break;
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
  return out;
}

const monthFmt = new Intl.DateTimeFormat("ar-SA-u-nu-latn-ca-gregory", { month: "short", timeZone: "UTC" });
export const monthLabel = (key: string) => monthFmt.format(new Date(`${key}-15T00:00:00Z`));

/** Sums values per month key (YYYY-MM of the given Riyadh date). */
export function byMonth<T>(rows: T[], date: (r: T) => string | null | undefined, value: (r: T) => number, months: string[]): number[] {
  const idx = new Map(months.map((m, i) => [m, i]));
  const out = months.map(() => 0);
  for (const r of rows) {
    const d = date(r);
    if (!d) continue;
    const i = idx.get(d.slice(0, 7));
    if (i !== undefined) out[i] += value(r);
  }
  return out;
}

export const pct = (part: number, whole: number): number | null => (whole > 0 ? Math.round((part / whole) * 100) : null);

/** Renewal rate: renewals completed ÷ (renewals completed + memberships that lapsed) in the period. */
export function renewalRate(renewed: number, lapsed: number): number | null {
  return pct(renewed, renewed + lapsed);
}

export function daysUntil(today: string, date: string): number {
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400_000);
}

/** Expiring within N days (inclusive), not already expired. */
export function expiringWithin(endDates: (string | null)[], today: string, days: number): number {
  return endDates.filter((d) => d !== null && daysUntil(today, d) >= 0 && daysUntil(today, d) <= days).length;
}

/** RFC 4180 CSV with a UTF-8 BOM so Excel opens Arabic correctly. */
export function toCsv(rows: (string | number | null)[][]): string {
  const cell = (v: string | number | null) => {
    const s = v === null ? "" : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

export const sar = (n: number) => `${Math.round(n).toLocaleString("en-US")} ر.س`;
