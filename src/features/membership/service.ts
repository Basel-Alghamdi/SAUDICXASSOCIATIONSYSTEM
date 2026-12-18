import "server-only";
import { adminDb } from "@/lib/supabase/admin";
import { logAction } from "@/lib/audit";
import type { Staff } from "@/lib/auth";
import { env } from "@/lib/env";
import { renderEmail, sendEmail } from "@/lib/integrations/email";
import { createTapCheckout, getTapCharge, paymentMode } from "@/lib/integrations/payments";
import { riyadhToday } from "@/features/memberships/activeCount";
import {
  amountDue,
  applicantOf,
  newPeriod,
  parseApplication,
  renewalEnd,
  shouldRemind,
  statusAfterReview,
  type IndividualApplication,
  type OrganizationApplication,
  type PlanKind,
} from "./journey";

export class JourneyError extends Error {
  constructor(public userMessage: string) {
    super(userMessage);
  }
}

export type Plan = {
  id: string;
  code: string;
  name_ar: string;
  kind: PlanKind;
  price_sar: number | null;
  duration_months: number;
  benefits: string[];
  requires_review: boolean;
  requires_board_approval: boolean;
  active: boolean;
};

export type Application = {
  id: string;
  public_token: string;
  kind: "new" | "renewal";
  plan_id: string;
  status: string;
  data: Record<string, unknown>;
  applicant_name: string | null;
  applicant_email: string | null;
  applicant_phone: string | null;
  membership_id: string | null;
  member_id: string | null;
  organization_id: string | null;
  agreed_amount_sar: number | null;
  board_approved_by: string | null;
  board_approved_at: string | null;
  rejected_reason: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
};

const db = () => adminDb();
const money = (n: number) => n.toLocaleString("ar-SA-u-nu-latn");
const dateAr = (iso: string) =>
  new Intl.DateTimeFormat("ar-SA-u-nu-latn-ca-gregory", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${iso}T00:00:00Z`),
  );

export async function getPlan(by: { id?: string; code?: string }): Promise<Plan | null> {
  let q = db().from("membership_plans").select("*");
  q = by.id ? q.eq("id", by.id) : q.eq("code", by.code ?? "");
  const { data } = await q.maybeSingle();
  return data ? ({ ...data, price_sar: data.price_sar === null ? null : Number(data.price_sar) } as Plan) : null;
}

export async function getApplicationByToken(token: string): Promise<Application | null> {
  if (!/^[0-9a-f-]{36}$/i.test(token)) return null;
  const { data } = await db().from("applications").select("*").eq("public_token", token).maybeSingle();
  return data as Application | null;
}

export async function getApplication(id: string): Promise<Application | null> {
  const { data } = await db().from("applications").select("*").eq("id", id).maybeSingle();
  return data as Application | null;
}

async function setStatus(app: Application, to: string, patch: Record<string, unknown>, actor: { type: "user" | "system"; id?: string | null }) {
  const { data, error } = await db()
    .from("applications")
    .update({ ...patch, status: to })
    .eq("id", app.id)
    .eq("status", app.status) // optimistic lock
    .select("*")
    .maybeSingle();
  if (error) throw new Error(`application ${app.status}→${to}: ${error.message}`);
  if (!data) throw new JourneyError("تغيّرت حالة الطلب، حدّث الصفحة.");
  await logAction({
    actorType: actor.type,
    actorId: actor.id ?? null,
    action: `application.${to}`,
    entity: "applications",
    entityId: app.id,
    before: { status: app.status },
    after: { status: to, ...patch },
  });
  return data as Application;
}

const statusUrl = (app: Pick<Application, "public_token">) => `${env.appBaseUrl()}/join/status/${app.public_token}`;
const payUrl = (app: Pick<Application, "public_token">) => `${env.appBaseUrl()}/join/pay/${app.public_token}`;

async function emailApplicant(app: Application, key: string, vars: Record<string, string>, button?: { label: string; url: string }) {
  if (!app.applicant_email) return;
  const email = await renderEmail(key, { name: app.applicant_name ?? "", ...vars }, button);
  await sendEmail({ to: { email: app.applicant_email, name: app.applicant_name ?? undefined }, ...email, templateKey: key });
}

// ---------------------------------------------------------------------------
// 1. Apply (public)
// ---------------------------------------------------------------------------
export async function submitApplication(planCode: string, raw: Record<string, unknown>) {
  const plan = await getPlan({ code: planCode });
  if (!plan || !plan.active) throw new JourneyError("هذه العضوية غير متاحة حالياً.");
  const parsed = parseApplication(plan.kind, raw, plan.code);
  if (!parsed.success) {
    return { ok: false as const, fieldErrors: Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])) };
  }
  const data = parsed.data as IndividualApplication | OrganizationApplication;
  const who = applicantOf(plan.kind, data);

  // Light abuse protection: at most 3 applications per email per day.
  const since = new Date(Date.now() - 86400000).toISOString();
  const { count } = await db().from("applications").select("id", { count: "exact", head: true }).eq("applicant_email", who.email).gte("created_at", since);
  if ((count ?? 0) >= 3) throw new JourneyError("استلمنا عدة طلبات من هذا البريد اليوم. تواصل معنا إذا احتجت مساعدة.");

  const { agree: _agree, ...stored } = data;
  void _agree;
  const { data: app, error } = await db()
    .from("applications")
    .insert({
      plan_id: plan.id,
      kind: "new",
      status: "submitted",
      data: { ...stored, plan_code: plan.code, plan_kind: plan.kind },
      applicant_name: who.org ? `${who.name} — ${who.org}` : who.name,
      applicant_email: who.email,
      applicant_phone: who.phone,
    })
    .select("*")
    .single();
  if (error || !app) throw new Error(`submitApplication: ${error?.message}`);
  await logAction({ actorType: "user", actorId: who.email, action: "application.submitted", entity: "applications", entityId: app.id, after: { plan: plan.code } });
  await emailApplicant(app as Application, "application_received", { plan_name: plan.name_ar }, { label: "متابعة الطلب", url: statusUrl(app) });
  return { ok: true as const, token: (app as Application).public_token };
}

// ---------------------------------------------------------------------------
// 2. Review (admin) and board approval
// ---------------------------------------------------------------------------
async function moveToPayment(app: Application, plan: Plan, actor: Staff) {
  const amount = amountDue(plan.price_sar, app.agreed_amount_sar);
  if (amount === null) throw new JourneyError("هذه العضوية حسب الاتفاق: أدخل المبلغ المتفق عليه.");
  const updated = await setStatus(app, "awaiting_payment", {}, { type: "user", id: actor.userId });
  await db().from("payments").insert({ application_id: app.id, amount_sar: amount, status: "pending", is_demo: app.is_demo });
  await emailApplicant(updated, "application_approved_pay", { plan_name: plan.name_ar, amount: money(amount) }, { label: "ادفع الآن", url: payUrl(app) });
  return updated;
}

export async function approveApplication(admin: Staff, id: string, agreedAmount?: number | null) {
  if (admin.role !== "admin") throw new JourneyError("المراجعة للمسؤولين فقط.");
  const app = await getApplication(id);
  if (!app || !["submitted", "under_review"].includes(app.status)) throw new JourneyError("تم التعامل مع هذا الطلب مسبقاً.");
  const plan = await getPlan({ id: app.plan_id });
  if (!plan) throw new JourneyError("الخطة غير موجودة.");
  if (plan.price_sar === null) {
    if (!agreedAmount || agreedAmount <= 0) throw new JourneyError("هذه العضوية حسب الاتفاق: أدخل المبلغ المتفق عليه.");
  }
  const reviewed = { reviewed_by: admin.userId, reviewed_at: new Date().toISOString(), ...(agreedAmount ? { agreed_amount_sar: agreedAmount } : {}) };
  const next = statusAfterReview(plan.requires_board_approval, Boolean(app.board_approved_at));
  if (next === "awaiting_board") return setStatus(app, "awaiting_board", reviewed, { type: "user", id: admin.userId });
  const { data: withReview } = await db().from("applications").update(reviewed).eq("id", app.id).select("*").single();
  return moveToPayment(withReview as Application, plan, admin);
}

export async function boardApproveApplication(staff: Staff, id: string) {
  if (staff.role !== "admin" && staff.role !== "board") throw new JourneyError("موافقة المجلس لأعضاء المجلس أو المسؤولين فقط.");
  const app = await getApplication(id);
  if (!app || app.status !== "awaiting_board") throw new JourneyError("الطلب ليس بانتظار موافقة المجلس.");
  const plan = await getPlan({ id: app.plan_id });
  if (!plan) throw new JourneyError("الخطة غير موجودة.");
  const { data } = await db()
    .from("applications")
    .update({ board_approved_by: staff.userId, board_approved_at: new Date().toISOString() })
    .eq("id", id)
    .select("*")
    .single();
  await logAction({ actorType: "user", actorId: staff.userId, action: "application.board_approved", entity: "applications", entityId: id });
  return moveToPayment(data as Application, plan, staff);
}

export async function rejectApplication(admin: Staff, id: string, reason: string) {
  if (admin.role !== "admin") throw new JourneyError("المراجعة للمسؤولين فقط.");
  const why = reason.trim();
  if (why.length < 3) throw new JourneyError("اكتب سبباً مختصراً.");
  const app = await getApplication(id);
  if (!app || !["submitted", "under_review", "awaiting_board"].includes(app.status)) throw new JourneyError("تم التعامل مع هذا الطلب مسبقاً.");
  const updated = await setStatus(app, "rejected", { rejected_reason: why.slice(0, 1000), reviewed_by: admin.userId, reviewed_at: new Date().toISOString() }, { type: "user", id: admin.userId });
  await emailApplicant(updated, "application_rejected", { reason: why });
}

// ---------------------------------------------------------------------------
// 3. Payment (Tap test mode, or «دفع تجريبي») → 4. Activation
// ---------------------------------------------------------------------------
export async function pendingPayment(app: Application) {
  const { data } = await db()
    .from("payments")
    .select("*")
    .eq("application_id", app.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data as { id: string; amount_sar: number; status: string; provider: string | null; provider_ref: string | null; checkout_url: string | null } | null;
}

/** Starts payment. Returns the Tap URL to redirect to, or null in mock mode. */
export async function startCheckout(token: string): Promise<string | null> {
  const app = await getApplicationByToken(token);
  if (!app || app.status !== "awaiting_payment") throw new JourneyError("لا يوجد مبلغ مستحق على هذا الطلب.");
  const payment = await pendingPayment(app);
  if (!payment || payment.status === "paid") throw new JourneyError("تم الدفع مسبقاً.");
  if (paymentMode() !== "tap") return null;
  const plan = await getPlan({ id: app.plan_id });
  const charge = await createTapCheckout({
    amountSar: Number(payment.amount_sar),
    description: `${app.kind === "renewal" ? "تجديد" : "عضوية"} ${plan?.name_ar ?? ""} — جمعية تجربة العميل`,
    reference: payment.id,
    customer: { name: app.applicant_name ?? "عضو", email: app.applicant_email ?? "", phone: app.applicant_phone ?? "" },
    returnUrl: `${env.appBaseUrl()}/join/pay/${app.public_token}/return`,
  });
  await db().from("payments").update({ provider: "tap", provider_ref: charge.chargeId, checkout_url: charge.url }).eq("id", payment.id);
  await logAction({ actorType: "system", action: "payment.checkout_created", entity: "payments", entityId: payment.id, after: { provider: "tap", charge: charge.chargeId } });
  return charge.url;
}

/** «دفع تجريبي»: marks the payment paid through the same activation path. Only when Tap is not configured. */
export async function completeMockPayment(token: string) {
  if (paymentMode() === "tap") throw new JourneyError("الدفع التجريبي غير متاح.");
  const app = await getApplicationByToken(token);
  if (!app || app.status !== "awaiting_payment") throw new JourneyError("لا يوجد مبلغ مستحق على هذا الطلب.");
  const payment = await pendingPayment(app);
  if (!payment) throw new JourneyError("لا يوجد مبلغ مستحق على هذا الطلب.");
  await markPaid(payment.id, "mock", `mock-${Date.now()}`);
  return activate(app.id);
}

/** Tap redirected back: verify the charge server-side before activating. */
export async function completeTapPayment(token: string, chargeId: string) {
  const app = await getApplicationByToken(token);
  if (!app) throw new JourneyError("الطلب غير موجود.");
  if (app.status === "completed") return app;
  const payment = await pendingPayment(app);
  if (!payment || payment.provider_ref !== chargeId) throw new JourneyError("عملية الدفع غير مطابقة.");
  const charge = await getTapCharge(chargeId);
  if (!charge.paid) {
    await logAction({ actorType: "system", action: "payment.not_captured", entity: "payments", entityId: payment.id, after: { status: charge.status } });
    throw new JourneyError("لم تكتمل عملية الدفع. حاول مرة أخرى.");
  }
  if (Math.abs(charge.amount - Number(payment.amount_sar)) > 0.01) throw new JourneyError("مبلغ الدفع غير مطابق، تواصل معنا.");
  await markPaid(payment.id, "tap", chargeId);
  return activate(app.id);
}

/** Admin: payment received another way (e.g. bank transfer). Same activation path. */
export async function confirmManualPayment(admin: Staff, id: string) {
  if (admin.role !== "admin" && admin.role !== "finance") throw new JourneyError("لهذا الإجراء: المسؤول أو المالية.");
  const app = await getApplication(id);
  if (!app || app.status !== "awaiting_payment") throw new JourneyError("الطلب ليس بانتظار الدفع.");
  const payment = await pendingPayment(app);
  if (!payment) throw new JourneyError("لا يوجد مبلغ مستحق.");
  await markPaid(payment.id, "manual", `manual-by-${admin.userId}`);
  await logAction({ actorType: "user", actorId: admin.userId, action: "payment.confirmed_manually", entity: "payments", entityId: payment.id });
  return activate(app.id);
}

async function markPaid(paymentId: string, provider: string, ref: string) {
  const { data } = await db()
    .from("payments")
    .update({ status: "paid", provider, provider_ref: ref, paid_at: new Date().toISOString() })
    .eq("id", paymentId)
    .neq("status", "paid")
    .select("id, amount_sar")
    .maybeSingle();
  if (data) await logAction({ actorType: "system", action: "payment.paid", entity: "payments", entityId: paymentId, after: { provider, amount_sar: data.amount_sar } });
}

/**
 * Activation (idempotent). New: creates the member/organization and the membership with its number.
 * Renewal: extends the existing membership. Then the welcome email, and it appears in the register.
 */
export async function activate(applicationId: string): Promise<Application> {
  const app = await getApplication(applicationId);
  if (!app) throw new Error("application not found");
  if (app.status === "completed") return app;
  if (app.status !== "awaiting_payment") throw new JourneyError("الطلب غير جاهز للتفعيل.");
  const plan = await getPlan({ id: app.plan_id });
  if (!plan) throw new Error("plan not found");
  const payment = await pendingPayment(app);
  if (!payment || payment.status !== "paid") throw new JourneyError("الدفع غير مكتمل.");
  const today = riyadhToday();
  const d = app.data as Record<string, string>;

  let membershipId: string;
  let number: string;
  let endsAt: string;

  if (app.kind === "renewal" && app.membership_id) {
    const { data: ms } = await db().from("memberships").select("*").eq("id", app.membership_id).single();
    endsAt = renewalEnd(today, ms.ends_at, plan.duration_months);
    const { data: after } = await db()
      .from("memberships")
      .update({ ends_at: endsAt, status: "active", reminder_count: 0, last_reminder_at: null })
      .eq("id", app.membership_id)
      .select("*")
      .single();
    await logAction({ actorType: "system", action: "membership.renewed", entity: "memberships", entityId: ms.id, before: { ends_at: ms.ends_at, status: ms.status }, after: { ends_at: after.ends_at, status: after.status } });
    membershipId = ms.id;
    number = ms.membership_number;
  } else {
    let memberId: string | null = null;
    let orgId: string | null = null;
    if (plan.kind === "organization") {
      const { data: org, error } = await db()
        .from("organizations")
        .insert({ name: d.org_name, cr_number: d.cr_number, sector: d.sector, city: d.city, contact_name: d.contact_name, contact_email: d.email, contact_phone: d.phone, is_demo: app.is_demo })
        .select("id")
        .single();
      if (error) throw new Error(`organization: ${error.message}`);
      orgId = org.id;
    } else {
      const { data: m, error } = await db()
        .from("members")
        .insert({ full_name: d.full_name, email: d.email, phone: d.phone, city: d.city, job_title: d.job_title, is_demo: app.is_demo })
        .select("id")
        .single();
      if (error) throw new Error(`member: ${error.message}`);
      memberId = m.id;
    }
    const { data: seq, error: seqErr } = await db().rpc("next_membership_number");
    if (seqErr) throw new Error(`membership number: ${seqErr.message}`);
    number = seq as string;
    const period = newPeriod(today, plan.duration_months);
    endsAt = period.ends_at;
    const { data: ms, error } = await db()
      .from("memberships")
      .insert({ plan_id: plan.id, member_id: memberId, organization_id: orgId, application_id: app.id, status: "active", membership_number: number, ...period, is_demo: app.is_demo })
      .select("id")
      .single();
    if (error) throw new Error(`membership: ${error.message}`);
    membershipId = ms.id;
    await logAction({ actorType: "system", action: "membership.activated", entity: "memberships", entityId: ms.id, after: { membership_number: number, plan: plan.code, ...period } });
    await db().from("applications").update({ member_id: memberId, organization_id: orgId }).eq("id", app.id);
  }

  await db().from("payments").update({ membership_id: membershipId }).eq("id", payment.id);
  const done = await setStatus({ ...app }, "completed", { membership_id: membershipId }, { type: "system" });
  await emailApplicant(done, "membership_welcome", { plan_name: plan.name_ar, membership_number: number, ends_at: dateAr(endsAt) });
  return done;
}

// ---------------------------------------------------------------------------
// 5. Renewal
// ---------------------------------------------------------------------------
/** From the reminder email: opens (or reuses) a renewal with a pending payment. Returns its token. */
export async function startRenewal(membershipId: string): Promise<string> {
  if (!/^[0-9a-f-]{36}$/i.test(membershipId)) throw new JourneyError("الرابط غير صحيح.");
  const { data: reg } = await db().from("membership_register").select("*").eq("membership_id", membershipId).maybeSingle();
  if (!reg) throw new JourneyError("العضوية غير موجودة.");
  const { data: open } = await db()
    .from("applications")
    .select("public_token")
    .eq("membership_id", membershipId)
    .eq("kind", "renewal")
    .eq("status", "awaiting_payment")
    .maybeSingle();
  if (open) return open.public_token;
  const plan = await getPlan({ code: reg.plan_code });
  if (!plan || plan.price_sar === null) throw new JourneyError("تجديد هذه العضوية يتم بالتواصل مع الجمعية.");
  const { data: app, error } = await db()
    .from("applications")
    .insert({
      plan_id: plan.id,
      kind: "renewal",
      status: "awaiting_payment",
      membership_id: membershipId,
      member_id: reg.member_id,
      organization_id: reg.organization_id,
      data: { plan_code: plan.code, membership_number: reg.membership_number },
      applicant_name: reg.holder_name,
      applicant_email: reg.holder_email,
      applicant_phone: reg.holder_phone,
      is_demo: reg.is_demo,
    })
    .select("*")
    .single();
  if (error || !app) throw new Error(`startRenewal: ${error?.message}`);
  await db().from("payments").insert({ application_id: app.id, membership_id: membershipId, amount_sar: plan.price_sar, status: "pending", is_demo: reg.is_demo });
  await logAction({ actorType: "user", actorId: reg.holder_email, action: "application.renewal_started", entity: "applications", entityId: app.id, after: { membership_number: reg.membership_number } });
  return app.public_token;
}

// ---------------------------------------------------------------------------
// 6. Renewal reminders (daily job + «شغّل التذكيرات الآن»)
// ---------------------------------------------------------------------------
export type ReminderRun = { checked: number; sent: number; mocked: number; failed: number };

export async function runRenewalReminders(actor: { type: "user" | "system"; id?: string | null }): Promise<ReminderRun> {
  const today = riyadhToday();
  const until = new Date(Date.parse(`${today}T00:00:00Z`) + 30 * 86400000).toISOString().slice(0, 10);
  const { data } = await db()
    .from("membership_register")
    .select("membership_id, membership_number, holder_name, holder_email, plan_name_ar, ends_at, status, last_reminder_at, reminder_count")
    .eq("status", "active")
    .gte("ends_at", today)
    .lte("ends_at", until);
  const due = (data ?? []).filter((r) => shouldRemind({ today, endsAt: r.ends_at, status: r.status, lastReminderAt: r.last_reminder_at }));
  const run: ReminderRun = { checked: data?.length ?? 0, sent: 0, mocked: 0, failed: 0 };

  for (const r of due) {
    if (!r.holder_email) continue;
    const days = Math.round((Date.parse(`${r.ends_at}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000);
    const email = await renderEmail(
      "membership_renewal_reminder",
      { name: r.holder_name, plan_name: r.plan_name_ar, membership_number: r.membership_number ?? "", ends_at: dateAr(r.ends_at), days_left: String(days) },
      { label: "جدّد عضويتك", url: `${env.appBaseUrl()}/join/renew/${r.membership_id}` },
    );
    const res = await sendEmail({ to: { email: r.holder_email, name: r.holder_name }, ...email, templateKey: "membership_renewal_reminder" });
    run[res.status === "sent" ? "sent" : res.status === "mocked" ? "mocked" : "failed"]++;
    if (res.status !== "failed") {
      await db()
        .from("memberships")
        .update({ last_reminder_at: new Date().toISOString(), reminder_count: (r.reminder_count ?? 0) + 1 })
        .eq("id", r.membership_id);
    }
  }
  await db().from("settings").upsert({ key: "reminders_last_run", value: { date: today, ...run } });
  await logAction({ actorType: actor.type, actorId: actor.id ?? null, action: "reminders.run", entity: "memberships", after: run });
  return run;
}

/** Called by the worker: runs the reminders once a day after 09:00 Riyadh. */
export async function maybeRunDailyReminders(): Promise<void> {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Riyadh", hour: "2-digit", hour12: false }).format(new Date()));
  if (hour < 9) return;
  const { data } = await db().from("settings").select("value").eq("key", "reminders_last_run").maybeSingle();
  if ((data?.value as { date?: string } | null)?.date === riyadhToday()) return;
  await runRenewalReminders({ type: "system" });
}
