"use server";

import { pageNote } from "@/lib/pageContext";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { getCurrentStaff } from "@/lib/auth";
import { formatTicketNumber } from "@/features/tickets/state";
import { getTicket, transition } from "@/features/tickets/repo";
import {
  TicketError,
  answerClarification,
  approveTicket,
  closeTicket,
  proceedAfterApproval,
  rejectTicket,
  submitTicket,
  triageTicket,
} from "@/features/tickets/service";
import { startRollback } from "@/features/tickets/pipeline";

export type ActionResult = { ok: true; message?: string } | { ok: false; error: string };
export type SubmitState = { ok?: boolean; error?: string; ticketId?: string; number?: string };

const friendly = (e: unknown) => {
  if (e instanceof TicketError) return e.userMessage;
  console.error("[tickets action]", e);
  return "حدث خطأ غير متوقع، حاول مرة أخرى بعد قليل.";
};

export async function submitTicketAction(_prev: SubmitState, formData: FormData): Promise<SubmitState> {
  const staff = await getCurrentStaff();
  if (!staff) return { error: "انتهت الجلسة، سجّل الدخول مرة أخرى." };
  try {
    const files = formData.getAll("screenshots").filter((f): f is File => f instanceof File);
    // The page the user came from, so the plan targets it (validated against the app map; empty if unknown).
    const description = String(formData.get("description") ?? "").trim() + pageNote(String(formData.get("page") ?? ""));
    const ticket = await submitTicket(staff, description, files);
    after(() => triageTicket(ticket.id)); // AI summary + email #1, after the response
    revalidatePath("/app/tickets/mine");
    return { ok: true, ticketId: ticket.id, number: formatTicketNumber(ticket.number) };
  } catch (e) {
    return { error: friendly(e) };
  }
}

export async function approveAction(ticketId: string): Promise<ActionResult> {
  const staff = await getCurrentStaff();
  if (!staff) return { ok: false, error: "انتهت الجلسة، سجّل الدخول مرة أخرى." };
  try {
    await approveTicket(staff, ticketId);
    after(() => proceedAfterApproval(ticketId)); // settings apply / GitHub issue, after the response
    revalidatePath(`/app/tickets/${ticketId}`);
    revalidatePath("/app/tickets");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: friendly(e) };
  }
}

export async function rejectAction(ticketId: string, reason: string): Promise<ActionResult> {
  const staff = await getCurrentStaff();
  if (!staff) return { ok: false, error: "انتهت الجلسة، سجّل الدخول مرة أخرى." };
  try {
    await rejectTicket(staff, ticketId, reason);
    revalidatePath(`/app/tickets/${ticketId}`);
    revalidatePath("/app/tickets");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: friendly(e) };
  }
}

export async function rollbackAction(ticketId: string): Promise<ActionResult> {
  const staff = await getCurrentStaff();
  if (staff?.role !== "admin") return { ok: false, error: "هذا الإجراء للمسؤولين فقط." };
  const ticket = await getTicket(ticketId);
  if (!ticket) return { ok: false, error: "الطلب غير موجود." };
  const res = await startRollback(ticket, { actorType: "user", actorId: staff.userId, reason: `Manual rollback by ${staff.fullName}` });
  revalidatePath(`/app/tickets/${ticketId}`);
  return res.ok ? { ok: true, message: res.message } : { ok: false, error: res.message };
}

/** Tech team: send a failed ticket back to the build queue. */
export async function retryAction(ticketId: string): Promise<ActionResult> {
  const staff = await getCurrentStaff();
  if (staff?.role !== "admin" && staff?.role !== "tech_reviewer") return { ok: false, error: "غير مسموح." };
  const ticket = await getTicket(ticketId);
  if (!ticket || !["failed", "rolled_back"].includes(ticket.status) || ticket.size === "settings") {
    return { ok: false, error: "لا يمكن إعادة المحاولة لهذا الطلب." };
  }
  await transition(ticket, "queued", {
    actorType: "user",
    actorId: staff.userId,
    messageAr: "إعادة المحاولة",
    patch: {
      last_error: null, fix_attempts: 0, pr_number: null, pr_url: null, pr_node_id: null,
      pr_head_sha: null, checks_status: null, checks_sha: null, github_issue_number: null, github_issue_url: null,
    },
  });
  revalidatePath(`/app/tickets/${ticketId}`);
  return { ok: true };
}

export async function answerClarificationAction(ticketId: string, answer: string): Promise<ActionResult> {
  const staff = await getCurrentStaff();
  if (!staff) return { ok: false, error: "انتهت الجلسة، سجّل الدخول مرة أخرى." };
  try {
    await answerClarification(staff, ticketId, answer);
    after(() => triageTicket(ticketId)); // re-triage with the answer; it will not ask again
    revalidatePath(`/app/tickets/${ticketId}`);
    revalidatePath("/app/tickets/mine");
    return { ok: true, message: "شكراً! وصلنا جوابك." };
  } catch (e) {
    return { ok: false, error: friendly(e) };
  }
}

export async function closeTicketAction(ticketId: string, reason: string): Promise<ActionResult> {
  const staff = await getCurrentStaff();
  if (!staff) return { ok: false, error: "انتهت الجلسة، سجّل الدخول مرة أخرى." };
  try {
    await closeTicket(staff, ticketId, reason);
    revalidatePath(`/app/tickets/${ticketId}`);
    revalidatePath("/app/tickets");
    return { ok: true, message: "تم إغلاق الطلب." };
  } catch (e) {
    return { ok: false, error: friendly(e) };
  }
}
