// Pure helpers for the admin agent's event tools (unit-tested).
import { normalizeDigits } from "@/features/tickets/triage";

/** Normalises Arabic text for loose title matching: digits, alef/yaa/taa-marbuta forms, diacritics, «ال». */
export function normalizeTitle(s: string): string {
  return normalizeDigits(s)
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .map((w) => w.replace(/^ال(?=\S{2,})/, ""))
    .filter(Boolean)
    .join(" ");
}

/** Scores how well an event title matches what the user said (share of the query's words found in the title). */
export function matchScore(query: string, title: string): number {
  const q = normalizeTitle(query).split(" ").filter((w) => w.length > 1);
  if (!q.length) return 0;
  const t = normalizeTitle(title);
  return q.filter((w) => t.includes(w)).length / q.length;
}

/** Best matches (score ≥ 0.5), most recent first among equals. */
export function bestMatches<T extends { title: string; starts_at: string }>(query: string, events: T[], limit = 3): T[] {
  return events
    .map((e) => ({ e, s: matchScore(query, e.title) }))
    .filter((x) => x.s >= 0.5)
    .sort((a, b) => b.s - a.s || Date.parse(b.e.starts_at) - Date.parse(a.e.starts_at))
    .slice(0, limit)
    .map((x) => x.e);
}
