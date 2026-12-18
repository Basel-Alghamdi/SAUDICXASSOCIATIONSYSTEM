import "server-only";
import { adminDb } from "@/lib/supabase/admin";
import { logAction } from "@/lib/audit";
import type { Staff } from "@/lib/auth";
import { env } from "@/lib/env";
import { isAiLive, structuredCall } from "@/lib/integrations/ai";
import appMap from "@/generated/app-map.json";
import {
  TriageOutputSchema,
  buildTriageSystemPrompt,
  buildTriageUserMessage,
  fallbackTriage,
  finalizeTriage,
  firstWords,
  mockTriageRaw,
  type AppMap,
  type TriageContext,
  type TriageOptions,
  type TriageResult,
} from "./triage";
import { describeSettingsChange, type SettingsChange } from "./settingsChange";
import { ACTIVE_CODE_STATUSES, CLOSABLE_STATUSES, statusAfterApproval } from "./state";
import { addEvent, countByStatus, getTicket, transition, patchTicket, type Ticket } from "./repo";
import { sendClarificationEmail, sendDoneEmail, sendNeedsApprovalEmail, sendTechAlert } from "./emails";
import { closeGithubArtifacts, startBuild } from "./pipeline";

export class TicketError extends Error {
  /** Message safe to show to the user (Arabic). */
  constructor(public userMessage: string) {
    super(userMessage);
  }
}

export const MAX_TICKETS_PER_DAY = 5;
const MAX_ATTACHMENTS = 3;
const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;

// ---------------------------------------------------------------------------
// 1. Submit
// ---------------------------------------------------------------------------
export async function submitTicket(staff: Staff, description: string, files: File[], channel: "web" | "voice" = "web"): Promise<Ticket> {
  const text = description.trim();
  if (text.length < 5) throw new TicketError("اكتب طلبك بشكل أوضح قليلاً.");
  if (text.length > 5000) throw new TicketError("الطلب طويل جداً، اختصره قليلاً.");

  const images = files.filter((f) => f && f.size > 0);
  if (images.length > MAX_ATTACHMENTS) throw new TicketError(`يمكنك إرفاق ${MAX_ATTACHMENTS} صور كحد أقصى.`);
  for (const f of images) {
    if (!f.type.startsWith("image/")) throw new TicketError("المرفقات يجب أن تكون صوراً.");
    if (f.size > MAX_ATTACHMENT_BYTES) throw new TicketError("حجم الصورة كبير، الحد ٥ ميغابايت.");
  }

  const db = adminDb();
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count } = await db
    .from("tickets")
    .select("id", { count: "exact", head: true })
    .eq("requester_id", staff.userId)
    .neq("status", "closed")
    .gte("created_at", since);
  if ((count ?? 0) >= MAX_TICKETS_PER_DAY) {
    throw new TicketError(`وصلت للحد اليومي (${MAX_TICKETS_PER_DAY} طلبات). جرّب بكرة إن شاء الله.`);
  }

  const { data, error } = await db
    .from("tickets")
    .insert({ title: firstWords(text), description: text, requester_id: staff.userId, status: "submitted", channel })
    .select("*")
    .single();
  if (error || !data) throw new Error(`submitTicket: ${error?.message}`);
  const ticket = data as Ticket;

  const paths: string[] = [];
  for (const [i, f] of images.entries()) {
    const ext = (f.name.split(".").pop() ?? "png").replace(/[^a-z0-9]/gi, "").slice(0, 5) || "png";
    const path = `${ticket.id}/${i + 1}.${ext}`;
    const { error: upErr } = await db.storage
      .from("ticket-attachments")
      .upload(path, f, { contentType: f.type, upsert: true });
    if (upErr) console.error("[tickets] attachment upload failed", upErr.message);
    else paths.push(path);
  }
  if (paths.length) await patchTicket(ticket.id, { attachments: paths });

  await Promise.all([
    addEvent(ticket.id, "submitted", "user", channel === "voice" ? "تم استلام الطلب (بالصوت)" : "تم استلام الطلب", { attachments: paths.length, channel }),
    logAction({
      actorType: "user",
      actorId: staff.userId,
      action: "ticket.submitted",
      entity: "tickets",
      entityId: ticket.id,
      after: { number: ticket.number, description: text, attachments: paths, channel },
    }),
  ]);
  return { ...ticket, attachments: paths };
}

// ---------------------------------------------------------------------------
// 2. AI summary (runs after the response; never blocks the user)
// ---------------------------------------------------------------------------
export async function triageContext(): Promise<TriageContext> {
  const db = adminDb();
  const [{ data: plans }, { data: templates }] = await Promise.all([
    db.from("membership_plans").select("code, name_ar, name_en, price_sar, active").order("sort"),
    db.from("message_templates").select("key"),
  ]);
  return {
    plans: (plans ?? []).map((p) => ({ ...p, price_sar: p.price_sar === null ? null : Number(p.price_sar) })),
    templateKeys: (templates ?? []).map((t) => t.key),
    appMap: appMap as AppMap,
  };
}

/** The full request text the AI sees: the original words plus our one question and its answer. */
export function requestTextFor(ticket: Pick<Ticket, "description" | "clarification_question_ar" | "clarification_answer">): string {
  if (!ticket.clarification_answer) return ticket.description;
  return `${ticket.description}\n\nسؤال التوضيح: ${ticket.clarification_question_ar ?? ""}\nجواب صاحب الطلب: ${ticket.clarification_answer}`;
}

export async function runTriage(ticket: Ticket, opts?: Partial<TriageOptions>): Promise<TriageResult> {
  const ctx = await triageContext();
  const options: TriageOptions = { allowClarify: !ticket.clarification_answer, ...opts };
  const text = requestTextFor(ticket);
  if (!isAiLive()) return finalizeTriage(mockTriageRaw(text, ctx), text, ctx, "mock", options);
  try {
    const raw = await structuredCall({
      schema: TriageOutputSchema,
      system: buildTriageSystemPrompt(ctx, options),
      user: buildTriageUserMessage(null, text),
    });
    return finalizeTriage(raw, text, ctx, "ai", options);
  } catch (e) {
    console.error("[triage] AI failed, using fallback:", e instanceof Error ? e.message : e);
    return fallbackTriage(text);
  }
}

export async function triageTicket(ticketId: string): Promise<void> {
  const ticket = await getTicket(ticketId);
  if (!ticket || ticket.status !== "submitted") return;
  const t = await runTriage(ticket);
  const actorId = t.source === "ai" ? env.anthropicModel() : t.source;
  const triagePatch = {
    title: t.title,
    ai_summary_ar: t.ai_summary_ar,
    size: t.size,
    ai_plan: { ...t.plan, raised_because: t.raised_because, source: t.source },
    settings_change: t.settings_change,
  };

  if (t.decision === "clarify") {
    const updated = await transition(ticket, "needs_clarification", {
      actorType: "ai",
      actorId,
      messageAr: "نحتاج توضيحاً بسيطاً من صاحب الطلب",
      patch: { ...triagePatch, clarification_question_ar: t.clarifying_question_ar },
      data: { question: t.clarifying_question_ar },
    });
    if (updated) await sendClarificationEmail(updated);
    return;
  }

  if (t.decision === "decline") {
    await transition(ticket, "rejected", {
      actorType: "ai",
      actorId,
      messageAr: "اعتذر المساعد الآلي عن الطلب قبل الاعتماد",
      patch: { ...triagePatch, rejected_reason: t.decline_reason_ar, declined_by_ai: true },
      data: { reason: t.decline_reason_ar },
    });
    return; // shown in the app only, like any rejection
  }

  const updated = await transition(ticket, "awaiting_approval", {
    actorType: "ai",
    actorId,
    messageAr: "تم إعداد الملخص وإرسال الطلب للاعتماد",
    patch: triagePatch,
    data: { size: t.size, source: t.source, raised_because: t.raised_because },
  });
  if (updated) await sendNeedsApprovalEmail(updated);
}

/** The requester answers our one question; the ticket goes back to triage (which may not ask again). */
export async function answerClarification(staff: Staff, ticketId: string, answer: string): Promise<Ticket> {
  const text = answer.trim();
  if (text.length < 2) throw new TicketError("اكتب جوابك باختصار.");
  if (text.length > 2000) throw new TicketError("الجواب طويل جداً، اختصره قليلاً.");
  const ticket = await getTicket(ticketId);
  if (!ticket || ticket.requester_id !== staff.userId) throw new TicketError("الطلب غير موجود.");
  if (ticket.status !== "needs_clarification") throw new TicketError("تم استلام جوابك مسبقاً.");
  const updated = await transition(ticket, "submitted", {
    actorType: "user",
    actorId: staff.userId,
    messageAr: "أجاب صاحب الطلب على سؤال التوضيح",
    patch: { clarification_answer: text },
    data: { answer: text },
  });
  if (!updated) throw new TicketError("تم استلام جوابك مسبقاً.");
  return updated;
}

/** Team cleanup: an admin closes a ticket with a reason (shown to the requester). */
export async function closeTicket(admin: Staff, ticketId: string, reason: string): Promise<void> {
  if (admin.role !== "admin") throw new TicketError("الإغلاق للمسؤولين فقط.");
  const why = reason.trim();
  if (why.length < 3) throw new TicketError("اكتب سبب الإغلاق.");
  const ticket = await getTicket(ticketId);
  if (!ticket) throw new TicketError("الطلب غير موجود.");
  if (!CLOSABLE_STATUSES.includes(ticket.status)) throw new TicketError("لا يمكن إغلاق الطلب في حالته الحالية.");
  const closed = await transition(ticket, "closed", {
    actorType: "user",
    actorId: admin.userId,
    messageAr: `أغلقه ${admin.fullName}`,
    patch: { closed_reason: why.slice(0, 1000), closed_by: admin.userId },
    data: { reason: why },
  });
  if (!closed) throw new TicketError("تغيّرت حالة الطلب، حدّث الصفحة.");
  await closeGithubArtifacts(closed, `Closed in Madar by ${admin.fullName}: ${why}`);
}

// ---------------------------------------------------------------------------
// 3. Approve / reject
// ---------------------------------------------------------------------------
export async function approveTicket(admin: Staff, ticketId: string): Promise<Ticket> {
  if (admin.role !== "admin") throw new TicketError("الاعتماد للمسؤولين فقط.");
  const ticket = await getTicket(ticketId);
  if (!ticket) throw new TicketError("الطلب غير موجود.");
  if (ticket.status !== "awaiting_approval") throw new TicketError("تم التعامل مع هذا الطلب مسبقاً.");
  const approved = await transition(ticket, "approved", {
    actorType: "user",
    actorId: admin.userId,
    approvedBy: admin.userId,
    messageAr: `اعتمده ${admin.fullName}`,
    patch: { approved_by: admin.userId, approved_at: new Date().toISOString() },
  });
  if (!approved) throw new TicketError("تم التعامل مع هذا الطلب مسبقاً.");
  return approved;
}

/** After approval: settings are applied instantly; code changes start building (or queue). */
export async function proceedAfterApproval(ticketId: string): Promise<void> {
  const ticket = await getTicket(ticketId);
  if (!ticket || ticket.status !== "approved") return;
  const size = ticket.size ?? "small";
  const active = await countByStatus([...ACTIVE_CODE_STATUSES]);
  const next = statusAfterApproval(size, Boolean(ticket.settings_change), active, env.maxActiveCodeTickets());

  if (next === "applying_settings") {
    const applying = await transition(ticket, "applying_settings", { actorType: "system", messageAr: "جاري تطبيق التغيير" });
    if (!applying) return;
    try {
      const summary = await applySettingsChange(applying.settings_change!, applying);
      const done = await transition(applying, "done", {
        actorType: "system",
        messageAr: "تم تطبيق التغيير",
        patch: { done_summary_ar: summary, deployed_at: new Date().toISOString() },
      });
      if (done) await sendDoneEmail(done);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      const failed = await transition(applying, "failed", { actorType: "system", patch: { last_error: msg }, data: { error: msg } });
      if (failed) await sendTechAlert(failed, "Settings change failed", msg);
    }
    return;
  }

  if (next === "queued") {
    await transition(ticket, "queued", { actorType: "system", messageAr: "في قائمة الانتظار — سيبدأ تلقائياً" });
    return;
  }
  await startBuild(ticket);
}

export async function rejectTicket(admin: Staff, ticketId: string, reason: string): Promise<void> {
  if (admin.role !== "admin") throw new TicketError("الرفض للمسؤولين فقط.");
  const why = reason.trim();
  if (why.length < 3) throw new TicketError("اكتب سبباً مختصراً للرفض.");
  const ticket = await getTicket(ticketId);
  if (!ticket) throw new TicketError("الطلب غير موجود.");
  if (ticket.status !== "awaiting_approval") throw new TicketError("تم التعامل مع هذا الطلب مسبقاً.");
  const rejected = await transition(ticket, "rejected", {
    actorType: "user",
    actorId: admin.userId,
    messageAr: `رفضه ${admin.fullName}`,
    patch: { rejected_reason: why.slice(0, 1000) },
    data: { reason: why },
  });
  if (!rejected) throw new TicketError("تم التعامل مع هذا الطلب مسبقاً.");
  // Rejection is shown in the app only — no email.
}

// ---------------------------------------------------------------------------
// Settings whitelist (no code)
// ---------------------------------------------------------------------------
export async function applySettingsChange(change: SettingsChange, ticket: Ticket): Promise<string> {
  const db = adminDb();
  if (change.action === "update_message_template") {
    const { data: before } = await db.from("message_templates").select("*").eq("key", change.template_key).single();
    if (!before) throw new Error(`template not found: ${change.template_key}`);
    const patch: Record<string, string> = {};
    if (change.subject_ar !== undefined) patch.subject_ar = change.subject_ar;
    if (change.body_ar !== undefined) patch.body_ar = change.body_ar;
    const { data: after, error } = await db.from("message_templates").update(patch).eq("key", change.template_key).select("*").single();
    if (error) throw new Error(error.message);
    await logAction({
      actorType: "system",
      actorId: `ticket:${ticket.number}`,
      action: "message_template.updated",
      entity: "message_templates",
      entityId: change.template_key,
      before,
      after,
      approvedBy: ticket.approved_by,
    });
    return describeSettingsChange(change);
  }

  const { data: before } = await db.from("membership_plans").select("*").eq("code", change.plan_code).single();
  if (!before) throw new Error(`plan not found: ${change.plan_code}`);
  const patch =
    change.action === "update_plan_price"
      ? { price_sar: change.new_price_sar }
      : change.action === "update_plan_benefits"
        ? { benefits: change.benefits }
        : { active: change.active };
  const { data: after, error } = await db.from("membership_plans").update(patch).eq("code", change.plan_code).select("*").single();
  if (error) throw new Error(error.message);
  await logAction({
    actorType: "system",
    actorId: `ticket:${ticket.number}`,
    action: `membership_plan.${change.action}`,
    entity: "membership_plans",
    entityId: before.id,
    before,
    after,
    approvedBy: ticket.approved_by,
  });
  return describeSettingsChange(change, before.name_ar);
}
