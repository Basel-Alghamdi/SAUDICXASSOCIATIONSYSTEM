import "server-only";
import { adminDb } from "@/lib/supabase/admin";
import { logAction } from "@/lib/audit";

const TABLES = [
  "membership_plans",
  "message_templates",
  "settings",
  "staff_profiles",
  "organizations",
  "members",
  "applications",
  "memberships",
  "payments",
  "tickets",
] as const;

/**
 * Exports the association's key tables as one JSON file to the private `backups` bucket before
 * every merge. Returns the storage path. Throws if the backup could not be written, so callers
 * never merge without a snapshot.
 */
export async function createSnapshot(ticketId: string, ticketNumber: string): Promise<string> {
  const db = adminDb();
  const dump: Record<string, unknown[]> = {};
  for (const table of TABLES) {
    const rows: unknown[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await db.from(table).select("*").range(from, from + 999);
      if (error) throw new Error(`snapshot ${table}: ${error.message}`);
      rows.push(...(data ?? []));
      if (!data || data.length < 1000) break;
    }
    dump[table] = rows;
  }
  const ts = new Date().toISOString().replace(/[:.]/g, "-");
  const path = `${ts}-${ticketNumber}.json`;
  const body = JSON.stringify({ created_at: new Date().toISOString(), ticket_id: ticketId, tables: dump });
  const { error } = await db.storage.from("backups").upload(path, body, { contentType: "application/json", upsert: false });
  if (error) throw new Error(`snapshot upload: ${error.message}`);
  await logAction({
    actorType: "system",
    action: "snapshot.created",
    entity: "backups",
    entityId: path,
    after: { ticket_id: ticketId, rows: Object.fromEntries(Object.entries(dump).map(([k, v]) => [k, v.length])) },
  });
  return `backups/${path}`;
}
