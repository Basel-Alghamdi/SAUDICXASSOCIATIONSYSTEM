import "server-only";
import { adminDb } from "@/lib/supabase/admin";
import { logAction } from "@/lib/audit";
import type { Staff } from "@/lib/auth";
import { env } from "@/lib/env";
import { renderEmail, sendEmail } from "@/lib/integrations/email";
import { riyadhToday } from "@/features/memberships/activeCount";
import { formatEventDate } from "@/features/events/model";
import { eventUrl } from "@/features/events/service";
import { LEVELS, newlyHigh, scoreRisk, type Level, type Risk } from "./risk";

export class MonitoringError extends Error {
  constructor(public userMessage: string) {
    super(userMessage);
  }
}

export type MemberRisk = Risk & {
  membershipId: string;
  memberId: string | null;
  name: string;
  email: string;
  plan: string;
  membershipNumber: string | null;
  isDemo: boolean;
  daysToExpiry: number | null;
};

const DAY = 86400_000;
const days = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);

async function rows<T>(q: PromiseLike<{ data: T[] | null; error: { message: string } | null }>, what: string): Promise<T[]> {
  const { data, error } = await q;
  if (error) throw new Error(`${what}: ${error.message}`);
  return data ?? [];
}

/** Computes leave-risk for every current membership (and those expired in the last 180 days). */
export async function computeRisks(now = new Date()): Promise<MemberRisk[]> {
  const db = adminDb();
  const today = riyadhToday();
  const since180 = new Date(now.getTime() - 180 * DAY).toISOString().slice(0, 10);
  const [register, members, orgs, regs, payments, memberships, clicks] = await Promise.all([
    rows<{ membership_id: string; member_id: string | null; organization_id: string | null; holder_name: string; holder_email: string; plan_name_ar: string; membership_number: string | null; register_status: string; starts_at: string | null; ends_at: string | null; is_demo: boolean }>(
      db.from("membership_register").select("membership_id, member_id, organization_id, holder_name, holder_email, plan_name_ar, membership_number, register_status, starts_at, ends_at, is_demo").neq("register_status", "pending").gte("ends_at", since180).limit(20000),
      "register",
    ),
    rows<{ id: string; phone: string | null; city: string | null; job_title: string | null; organization_id: string | null }>(db.from("members").select("id, phone, city, job_title, organization_id").limit(20000), "members"),
    rows<{ id: string; contact_phone: string | null; city: string | null; sector: string | null; cr_number: string | null }>(db.from("organizations").select("id, contact_phone, city, sector, cr_number").limit(5000), "orgs"),
    rows<{ email: string; created_at: string; checked_in_at: string | null; status: string }>(db.from("event_registrations").select("email, created_at, checked_in_at, status").limit(100000), "registrations"),
    rows<{ membership_id: string | null; status: string; paid_at: string | null }>(db.from("payments").select("membership_id, status, paid_at").limit(50000), "payments"),
    rows<{ id: string; reminder_count: number | null }>(db.from("memberships").select("id, reminder_count").limit(20000), "memberships"),
    rows<{ email: string; clicked_at: string | null }>(db.from("campaign_recipients").select("email, clicked_at").not("clicked_at", "is", null).limit(100000), "clicks"),
  ]);

  const memberById = new Map(members.map((m) => [m.id, m]));
  const orgById = new Map(orgs.map((o) => [o.id, o]));
  const reminders = new Map(memberships.map((m) => [m.id, m.reminder_count ?? 0]));
  const t = now.getTime();
  const byEmail = new Map<string, { attended12: number; regs6: number; clicks6: number; last: number }>();
  const touch = (email: string) => {
    const k = email.toLowerCase();
    let s = byEmail.get(k);
    if (!s) byEmail.set(k, (s = { attended12: 0, regs6: 0, clicks6: 0, last: 0 }));
    return s;
  };
  for (const r of regs) {
    const s = touch(r.email);
    const created = Date.parse(r.created_at);
    if (created > t - 182 * DAY) s.regs6++;
    s.last = Math.max(s.last, created);
    if (r.checked_in_at) {
      const c = Date.parse(r.checked_in_at);
      if (c > t - 365 * DAY && c <= t) s.attended12++;
      s.last = Math.max(s.last, c);
    }
  }
  for (const c of clicks) {
    const s = touch(c.email);
    const at = Date.parse(c.clicked_at!);
    if (at > t - 182 * DAY) s.clicks6++;
    s.last = Math.max(s.last, at);
  }
  const payByMembership = new Map<string, { failed: number; lastPaid: number }>();
  for (const p of payments) {
    if (!p.membership_id) continue;
    const s = payByMembership.get(p.membership_id) ?? { failed: 0, lastPaid: 0 };
    if (p.status === "failed") s.failed++;
    if (p.paid_at) s.lastPaid = Math.max(s.lastPaid, Date.parse(p.paid_at));
    payByMembership.set(p.membership_id, s);
  }

  return register.map((m) => {
    const act = byEmail.get(m.holder_email?.toLowerCase() ?? "") ?? { attended12: 0, regs6: 0, clicks6: 0, last: 0 };
    const pay = payByMembership.get(m.membership_id) ?? { failed: 0, lastPaid: 0 };
    const started = m.starts_at ? Date.parse(`${m.starts_at}T00:00:00+03:00`) : 0;
    const last = Math.max(act.last, pay.lastPaid, started);
    let missing = 0;
    let fields = 0;
    if (m.organization_id) {
      const o = orgById.get(m.organization_id);
      const vals = [o?.contact_phone, o?.city, o?.sector, o?.cr_number];
      fields = vals.length;
      missing = vals.filter((v) => !v).length;
    } else {
      const p = m.member_id ? memberById.get(m.member_id) : undefined;
      const vals = [p?.phone, p?.city, p?.job_title, p?.organization_id];
      fields = vals.length;
      missing = vals.filter((v) => !v).length;
    }
    const daysToExpiry = m.ends_at ? days(today, m.ends_at) : null;
    const risk = scoreRisk({
      daysToExpiry,
      eventsAttended12m: act.attended12,
      registrations6m: act.regs6,
      campaignClicks6m: act.clicks6,
      daysSinceActivity: last ? Math.max(0, Math.floor((t - last) / DAY)) : null,
      failedPayments: pay.failed,
      remindersIgnored: reminders.get(m.membership_id) ?? 0,
      profileMissing: missing,
      profileFields: fields,
    });
    return {
      ...risk,
      membershipId: m.membership_id,
      memberId: m.member_id,
      name: m.holder_name,
      email: m.holder_email,
      plan: m.plan_name_ar,
      membershipNumber: m.membership_number,
      isDemo: m.is_demo,
      daysToExpiry,
    };
  });
}

/** Recompute, store snapshots, and send ONE alert email to admins listing members that just became high. */
export async function refreshRisks(opts: { alert: boolean } = { alert: true }): Promise<{ total: number; high: number; medium: number; alerted: number }> {
  const db = adminDb();
  const risks = await computeRisks();
  const prevRows = await rows<{ membership_id: string; level: Level; alerted_at: string | null }>(db.from("member_risk").select("membership_id, level, alerted_at").limit(20000), "member_risk");
  const prev = new Map(prevRows.map((r) => [r.membership_id, r.level]));
  const fresh = new Set(newlyHigh(prev, risks.map((r) => ({ id: r.membershipId, level: r.level }))));
  const now = new Date().toISOString();
  const alertedAt = new Map(prevRows.map((r) => [r.membership_id, r.alerted_at]));
  for (let i = 0; i < risks.length; i += 500) {
    const batch = risks.slice(i, i + 500).map((r) => ({
      membership_id: r.membershipId,
      member_id: r.memberId,
      score: r.score,
      level: r.level,
      reasons: r.reasons,
      step: r.step,
      computed_at: now,
      alerted_at: r.level === "high" ? (fresh.has(r.membershipId) && opts.alert ? now : (alertedAt.get(r.membershipId) ?? null)) : null,
    }));
    const { error } = await db.from("member_risk").upsert(batch);
    if (error) throw new Error(`member_risk: ${error.message}`);
  }
  let alerted = 0;
  if (opts.alert && fresh.size > 0) {
    const list = risks.filter((r) => fresh.has(r.membershipId)).sort((a, b) => b.score - a.score);
    alerted = list.length;
    await emailAdmins("risk_alert_admins", list);
    await logAction({ actorType: "system", action: "risk.alert_sent", entity: "member_risk", after: { count: list.length, memberships: list.slice(0, 50).map((r) => r.membershipId) } });
  }
  return { total: risks.length, high: risks.filter((r) => r.level === "high").length, medium: risks.filter((r) => r.level === "medium").length, alerted };
}

async function emailAdmins(key: "risk_alert_admins" | "risk_weekly_followup", list: MemberRisk[]) {
  const { data: admins } = await adminDb().from("staff_profiles").select("full_name, email").eq("role", "admin").eq("active", true);
  const lines = list
    .slice(0, 40)
    .map((r) => `• ${r.name} — ${r.score}٪ (${LEVELS[r.level].label})${r.reasons[0] ? `: ${r.reasons[0]}` : ""}${r.isDemo ? " [تجريبي]" : ""}`)
    .join("\n");
  const more = list.length > 40 ? `\n… و${list.length - 40} آخرين` : "";
  const email = await renderEmail(key, { count: String(list.length), list: lines + more }, { label: "افتح مراقبة الأعضاء", url: `${env.appBaseUrl()}/app/monitoring` });
  for (const a of admins ?? []) await sendEmail({ to: { email: a.email, name: a.full_name }, ...email, templateKey: key });
}

/** Job: recompute hourly; weekly medium list on Sundays (Riyadh) once. */
export async function riskJob(now = new Date()): Promise<void> {
  const db = adminDb();
  const { data: last } = await db.from("settings").select("value").eq("key", "risk_last_run").maybeSingle();
  const lastAt = typeof last?.value === "object" && last?.value && "at" in last.value ? Date.parse(String((last.value as { at: string }).at)) : 0;
  if (now.getTime() - lastAt < 60 * 60_000) return;
  await db.from("settings").upsert({ key: "risk_last_run", value: { at: now.toISOString() } });
  await refreshRisks();

  const riyadh = new Date(now.getTime() + 3 * 3600_000);
  const week = `${riyadh.toISOString().slice(0, 10)}`;
  if (riyadh.getUTCDay() === 0 && riyadh.getUTCHours() >= 9) {
    const { data: w } = await db.from("settings").select("value").eq("key", "risk_weekly_last").maybeSingle();
    if ((w?.value as { day?: string } | undefined)?.day !== week) {
      await db.from("settings").upsert({ key: "risk_weekly_last", value: { day: week } });
      const medium = (await computeRisks(now)).filter((r) => r.level === "medium").sort((a, b) => b.score - a.score);
      if (medium.length) await emailAdmins("risk_weekly_followup", medium);
      await logAction({ actorType: "system", action: "risk.weekly_list_sent", entity: "member_risk", after: { count: medium.length } });
    }
  }
}

// ---------- one-click actions ----------

export async function nextMatchingEvent(isMember: boolean) {
  const { data } = await adminDb()
    .from("events")
    .select("id, slug, title, description, starts_at, audience, registration_open")
    .gt("starts_at", new Date().toISOString())
    .eq("registration_open", true)
    .order("starts_at")
    .limit(10);
  return (data ?? []).find((e) => e.audience === "public" || isMember) ?? null;
}

async function holder(membershipId: string) {
  const { data } = await adminDb().from("membership_register").select("membership_id, member_id, holder_name, holder_email, register_status").eq("membership_id", membershipId).maybeSingle();
  if (!data) throw new MonitoringError("العضوية غير موجودة.");
  return data;
}

export async function inviteToNextEvent(staff: Staff, membershipId: string): Promise<string> {
  const h = await holder(membershipId);
  const ev = await nextMatchingEvent(["active", "expiring"].includes(h.register_status));
  if (!ev) throw new MonitoringError("ما فيه فعالية قادمة مفتوحة للتسجيل الآن.");
  const email = await renderEmail(
    "member_event_invite",
    { name: h.holder_name, event_title: ev.title, event_date: formatEventDate(ev.starts_at), event_description: ev.description ?? "" },
    { label: "سجّل الآن", url: eventUrl(ev) },
  );
  const r = await sendEmail({ to: { email: h.holder_email, name: h.holder_name }, ...email, templateKey: "member_event_invite" });
  await logAction({ actorType: "user", actorId: staff.userId, action: "risk.invited_to_event", entity: "memberships", entityId: membershipId, after: { event: ev.id, email_status: r.status } });
  if (r.status === "failed") throw new MonitoringError("تعذّر إرسال الدعوة. حاول لاحقاً.");
  return r.status === "mocked" ? `سُجّلت الدعوة لـ «${ev.title}» (عنوان تجريبي، لم يُرسل إيميل).` : `أُرسلت دعوة «${ev.title}» إلى ${h.holder_name}.`;
}

export async function sendPersonalEmail(staff: Staff, membershipId: string, subject: string, body: string): Promise<string> {
  const h = await holder(membershipId);
  if (subject.trim().length < 3 || body.trim().length < 5) throw new MonitoringError("اكتب عنوان ونص الرسالة.");
  const email = await renderEmail("member_personal", { name: h.holder_name, subject: subject.trim(), body: body.trim() });
  const r = await sendEmail({ to: { email: h.holder_email, name: h.holder_name }, ...email, templateKey: "member_personal" });
  await logAction({ actorType: "user", actorId: staff.userId, action: "risk.personal_email", entity: "memberships", entityId: membershipId, after: { subject, email_status: r.status } });
  if (r.status === "failed") throw new MonitoringError("تعذّر الإرسال. حاول لاحقاً.");
  return r.status === "mocked" ? "سُجّلت الرسالة (عنوان تجريبي، لم يُرسل إيميل)." : `أُرسلت الرسالة إلى ${h.holder_name}.`;
}
