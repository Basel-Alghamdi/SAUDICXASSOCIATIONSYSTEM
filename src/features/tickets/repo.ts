import "server-only";
import { adminDb } from "@/lib/supabase/admin";
import { logAction, type ActorType } from "@/lib/audit";
import { assertTransition, type TicketSize, type TicketStatus } from "./state";
import type { SettingsChange } from "./settingsChange";
import type { TriagePlan } from "./triage";

export type Ticket = {
  id: string;
  number: number;
  title: string;
  description: string;
  requester_id: string;
  attachments: string[];
  status: TicketStatus;
  size: TicketSize | null;
  ai_summary_ar: string | null;
  ai_plan: (TriagePlan & { raised_because?: string[]; source?: string }) | null;
  settings_change: SettingsChange | null;
  approved_by: string | null;
  approved_at: string | null;
  rejected_reason: string | null;
  github_issue_number: number | null;
  github_issue_url: string | null;
  pr_number: number | null;
  pr_url: string | null;
  pr_node_id: string | null;
  pr_head_sha: string | null;
  checks_status: "pending" | "success" | "failure" | null;
  checks_sha: string | null;
  fix_attempts: number;
  merge_commit_sha: string | null;
  deploy_started_at: string | null;
  deployed_at: string | null;
  done_summary_ar: string | null;
  revert_pr_number: number | null;
  revert_merge_sha: string | null;
  last_error: string | null;
  clarification_question_ar: string | null;
  clarification_answer: string | null;
  declined_by_ai: boolean;
  replan_count: number;
  closed_reason: string | null;
  closed_by: string | null;
  channel: "web" | "voice";
  created_at: string;
  updated_at: string;
};

export type TicketPatch = Partial<Omit<Ticket, "id" | "number" | "created_at" | "updated_at">>;

export async function getTicket(id: string): Promise<Ticket | null> {
  const { data, error } = await adminDb().from("tickets").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(`getTicket: ${error.message}`);
  return data as Ticket | null;
}

export async function findTicketBy(column: "github_issue_number" | "pr_number" | "pr_head_sha" | "revert_pr_number", value: string | number) {
  const { data } = await adminDb().from("tickets").select("*").eq(column, value).order("created_at", { ascending: false }).limit(1);
  return (data?.[0] as Ticket | undefined) ?? null;
}

export async function listTicketsByStatus(statuses: TicketStatus[]): Promise<Ticket[]> {
  const { data, error } = await adminDb().from("tickets").select("*").in("status", statuses).order("created_at");
  if (error) throw new Error(`listTicketsByStatus: ${error.message}`);
  return (data ?? []) as Ticket[];
}

export async function countByStatus(statuses: TicketStatus[]): Promise<number> {
  const { count } = await adminDb().from("tickets").select("id", { count: "exact", head: true }).in("status", statuses);
  return count ?? 0;
}

export async function addEvent(
  ticketId: string,
  type: string,
  actorType: ActorType,
  messageAr: string | null,
  data?: unknown,
) {
  const { error } = await adminDb().from("ticket_events").insert({
    ticket_id: ticketId,
    type,
    actor_type: actorType,
    message_ar: messageAr,
    data: data ?? null,
  });
  if (error) console.error("[tickets] failed to write ticket_event", error.message);
}

/** Update fields without changing status. */
export async function patchTicket(id: string, patch: TicketPatch): Promise<void> {
  const { error } = await adminDb().from("tickets").update(patch).eq("id", id);
  if (error) throw new Error(`patchTicket: ${error.message}`);
}

/**
 * Moves a ticket from `ticket.status` to `to`, validated by the state machine and guarded by an
 * optimistic lock (only succeeds if the status is still what we read). Writes the timeline and
 * the audit log. Returns the updated ticket, or null if someone else moved it first.
 */
export async function transition(
  ticket: Ticket,
  to: TicketStatus,
  opts: {
    patch?: TicketPatch;
    actorType: ActorType;
    actorId?: string | null;
    messageAr?: string | null;
    data?: unknown;
    approvedBy?: string | null;
  },
): Promise<Ticket | null> {
  assertTransition(ticket.status, to);
  const { data, error } = await adminDb()
    .from("tickets")
    .update({ ...(opts.patch ?? {}), status: to })
    .eq("id", ticket.id)
    .eq("status", ticket.status)
    .select("*")
    .maybeSingle();
  if (error) throw new Error(`transition ${ticket.status}→${to}: ${error.message}`);
  if (!data) return null;
  await Promise.all([
    addEvent(ticket.id, `status:${to}`, opts.actorType, opts.messageAr ?? null, opts.data),
    logAction({
      actorType: opts.actorType,
      actorId: opts.actorId ?? null,
      action: `ticket.${to}`,
      entity: "tickets",
      entityId: ticket.id,
      before: { status: ticket.status },
      after: { status: to, ...(opts.patch ?? {}) },
      approvedBy: opts.approvedBy ?? ticket.approved_by,
    }),
  ]);
  return data as Ticket;
}
