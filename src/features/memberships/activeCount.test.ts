import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { countActiveMemberships, riyadhToday } from "./activeCount";

type Result = { count: number | null; error: { message: string } | null };

/** Minimal fake of the query builder that records the filters applied to each query. */
function fakeDb(results: Result[]) {
  const calls: { table: string; filters: string[] }[] = [];
  let i = 0;
  const db = {
    from(table: string) {
      const call = { table, filters: [] as string[] };
      calls.push(call);
      const result = results[i++];
      const q = {
        select: (_cols: string, opts: unknown) => (call.filters.push(`select:${JSON.stringify(opts)}`), q),
        eq: (col: string, val: string) => (call.filters.push(`eq:${col}=${val}`), q),
        or: (expr: string) => (call.filters.push(`or:${expr}`), q),
        then: (resolve: (r: Result) => unknown) => Promise.resolve(result).then(resolve),
      };
      return q;
    },
  };
  return { db: db as unknown as SupabaseClient, calls };
}

describe("riyadhToday", () => {
  it("uses the Riyadh calendar date", () => {
    expect(riyadhToday(new Date("2026-12-16T22:30:00Z"))).toBe("2026-12-17");
    expect(riyadhToday(new Date("2026-12-17T10:00:00Z"))).toBe("2026-12-17");
  });
});

describe("countActiveMemberships", () => {
  const now = new Date("2026-12-17T10:00:00Z");

  it("counts active memberships minus those outside their date range", async () => {
    const { db, calls } = fakeDb([
      { count: 12, error: null },
      { count: 2, error: null },
    ]);
    expect(await countActiveMemberships(db, now)).toBe(10);
    expect(calls.every((c) => c.table === "memberships")).toBe(true);
    expect(calls.every((c) => c.filters.includes("eq:status=active"))).toBe(true);
    expect(calls[1].filters).toContain("or:ends_at.lt.2026-12-17,starts_at.gt.2026-12-17");
    expect(calls[0].filters[0]).toContain('"head":true');
  });

  it("returns 0 when there are none", async () => {
    const { db } = fakeDb([
      { count: 0, error: null },
      { count: 0, error: null },
    ]);
    expect(await countActiveMemberships(db, now)).toBe(0);
  });

  it("returns null on error", async () => {
    const { db } = fakeDb([
      { count: 5, error: null },
      { count: null, error: { message: "boom" } },
    ]);
    expect(await countActiveMemberships(db, now)).toBeNull();
  });
});
