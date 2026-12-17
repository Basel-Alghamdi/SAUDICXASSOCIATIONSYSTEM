import "server-only";
import { adminDb } from "@/lib/supabase/admin";

export type ActorType = "user" | "ai" | "github" | "system";

export type AuditEntry = {
  actorType: ActorType;
  actorId?: string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  before?: unknown;
  after?: unknown;
  approvedBy?: string | null;
};

/**
 * Append one row to the insert-only audit log. Every change to association data goes through here.
 * Never throws: a failed audit write is reported to the server log rather than breaking the user's action.
 */
export async function logAction(entry: AuditEntry): Promise<void> {
  const { error } = await adminDb().from("audit_log").insert({
    actor_type: entry.actorType,
    actor_id: entry.actorId ?? null,
    action: entry.action,
    entity: entry.entity,
    entity_id: entry.entityId ?? null,
    before: entry.before ?? null,
    after: entry.after ?? null,
    approved_by: entry.approvedBy ?? null,
  });
  if (error) console.error("[audit] failed to write audit_log", error.message, entry.action);
}
