import type { SupabaseClient } from "@supabase/supabase-js";

/** Today's date (YYYY-MM-DD) in the association's time zone, to compare with `date` columns. */
export function riyadhToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/**
 * Number of memberships that are active right now: status `active` and today falls within
 * [starts_at, ends_at] (a missing date means open-ended). Pending/expired/cancelled are excluded.
 * Read-only. Returns null if the count could not be loaded.
 */
export async function countActiveMemberships(db: SupabaseClient, now: Date = new Date()): Promise<number | null> {
  const today = riyadhToday(now);
  const [all, outside] = await Promise.all([
    db.from("memberships").select("id", { count: "exact", head: true }).eq("status", "active"),
    db
      .from("memberships")
      .select("id", { count: "exact", head: true })
      .eq("status", "active")
      .or(`ends_at.lt.${today},starts_at.gt.${today}`),
  ]);
  if (all.error || outside.error || all.count === null || outside.count === null) return null;
  return Math.max(0, all.count - outside.count);
}
