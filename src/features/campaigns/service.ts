import "server-only";
import { adminDb } from "@/lib/supabase/admin";
import { logAction } from "@/lib/audit";
import type { Staff } from "@/lib/auth";
import { env } from "@/lib/env";
import { renderEmail, sendEmail } from "@/lib/integrations/email";
import { isDemoAddress } from "@/lib/integrations/emailFormat";
import {
  CampaignSchema,
  confirmationMatches,
  dedupeRecipients,
  planBatch,
  remainingAllowance,
  statsOf,
  type CampaignInput,
  type CampaignStatus,
  type Recipient,
  type RecipientStatus,
  type Segment,
} from "./model";

export class CampaignError extends Error {
  constructor(public userMessage: string) {
    super(userMessage);
  }
}

export type CampaignRow = {
  id: string;
  subject: string;
  body: string;
  cta_label: string | null;
  cta_url: string | null;
  segment: Segment;
  status: CampaignStatus;
  scheduled_at: string | null;
  sent_at: string | null;
  parent_id: string | null;
  stats: Record<string, number>;
  created_at: string;
};
const COLS = "id, subject, body, cta_label, cta_url, segment, status, scheduled_at, sent_at, parent_id, stats, created_at";

// ---------- audiences ----------

export async function resolveSegment(seg: Segment): Promise<Recipient[]> {
  const db = adminDb();
  const fromRegister = async (q: (b: ReturnType<typeof base>) => ReturnType<typeof base>) => {
    const { data, error } = await q(base());
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => ({ email: r.holder_email as string, name: r.holder_name as string, member_id: (r.member_id as string | null) ?? null }));
  };
  const base = () => db.from("membership_register").select("membership_id, member_id, holder_name, holder_email").limit(20000);

  let list: Recipient[] = [];
  switch (seg.type) {
    case "all_active":
      list = await fromRegister((b) => b.in("register_status", ["active", "expiring"]));
      break;
    case "expiring":
      list = await fromRegister((b) => b.eq("register_status", "expiring"));
      break;
    case "plan":
      list = await fromRegister((b) => b.in("register_status", ["active", "expiring"]).eq("plan_code", seg.plan_code!));
      break;
    case "high_risk": {
      const { data } = await db.from("member_risk").select("membership_id").eq("level", "high").limit(5000);
      const ids = (data ?? []).map((r) => r.membership_id as string);
      list = ids.length ? await fromRegister((b) => b.in("membership_id", ids)) : [];
      break;
    }
    case "event_attendees": {
      const { data } = await db.from("event_registrations").select("email, name, member_id").eq("event_id", seg.event_id!).eq("status", "accepted").not("checked_in_at", "is", null).limit(20000);
      list = (data ?? []).map((r) => ({ email: r.email as string, name: r.name as string, member_id: (r.member_id as string | null) ?? null }));
      break;
    }
    case "non_actors": {
      const { data } = await db.from("campaign_recipients").select("email, name, member_id").eq("campaign_id", seg.campaign_id!).in("status", ["sent", "demo"]).is("clicked_at", null).limit(20000);
      list = (data ?? []).map((r) => ({ email: r.email as string, name: (r.name as string | null) ?? null, member_id: (r.member_id as string | null) ?? null }));
      break;
    }
  }
  return dedupeRecipients(list);
}

export async function audienceSummary(seg: Segment): Promise<{ total: number; real: number; demo: number }> {
  const list = await resolveSegment(seg);
  const demo = list.filter((r) => isDemoAddress(r.email)).length;
  return { total: list.length, real: list.length - demo, demo };
}

// ---------- CRUD ----------

export async function listCampaigns(): Promise<CampaignRow[]> {
  const { data } = await adminDb().from("campaigns").select(COLS).order("created_at", { ascending: false }).limit(200);
  return (data ?? []) as CampaignRow[];
}

export async function getCampaign(id: string): Promise<CampaignRow | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data } = await adminDb().from("campaigns").select(COLS).eq("id", id).maybeSingle();
  return (data as CampaignRow | null) ?? null;
}

export async function recipientsOf(id: string) {
  const { data } = await adminDb().from("campaign_recipients").select("email, name, status, sent_at, clicked_at, error").eq("campaign_id", id).order("created_at").limit(20000);
  return (data ?? []) as { email: string; name: string | null; status: RecipientStatus; sent_at: string | null; clicked_at: string | null; error: string | null }[];
}

export async function createCampaign(staff: Staff, input: CampaignInput, parentId: string | null = null): Promise<string> {
  const { data, error } = await adminDb()
    .from("campaigns")
    .insert({ subject: input.subject, body: input.body, cta_label: input.cta_label, cta_url: input.cta_url, segment: input.segment, parent_id: parentId, created_by: staff.userId })
    .select("id")
    .single();
  if (error || !data) throw new CampaignError("تعذّر حفظ الحملة.");
  await logAction({ actorType: "user", actorId: staff.userId, action: "campaign.created", entity: "campaigns", entityId: data.id, after: { subject: input.subject, segment: input.segment } });
  return data.id as string;
}

/** «أعد الإرسال لمن لم يتفاعل»: a follow-up draft that targets recipients who did not click. */
export async function createFollowUp(staff: Staff, parentId: string): Promise<string> {
  const parent = await getCampaign(parentId);
  if (!parent || parent.status !== "sent") throw new CampaignError("أعد الإرسال بعد اكتمال إرسال الحملة.");
  const input = CampaignSchema.parse({
    subject: `تذكير: ${parent.subject}`.slice(0, 200),
    body: parent.body,
    cta_label: parent.cta_label ?? undefined,
    cta_url: parent.cta_url ?? undefined,
    segment: { type: "non_actors", campaign_id: parentId },
  });
  return createCampaign(staff, input, parentId);
}

// ---------- rendering ----------

const clickUrl = (token: string) => `${env.appBaseUrl()}/c/${token}`;

async function render(c: Pick<CampaignRow, "subject" | "body" | "cta_label" | "cta_url">, name: string, token: string | null) {
  return renderEmail("campaign", { subject: c.subject, name: name || "عضو الجمعية", body: c.body }, c.cta_url && c.cta_label ? { label: c.cta_label, url: token ? clickUrl(token) : c.cta_url } : undefined);
}

export async function previewHtml(c: Pick<CampaignRow, "subject" | "body" | "cta_label" | "cta_url">) {
  return (await render(c, "نورة", null)).html;
}

export async function testSend(staff: Staff, id: string, to: string): Promise<string> {
  const c = await getCampaign(id);
  if (!c) throw new CampaignError("الحملة غير موجودة.");
  const email = to.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new CampaignError("اكتب بريدك الإلكتروني الصحيح.");
  const r = await render(c, staff.fullName, null);
  const res = await sendEmail({ to: { email, name: staff.fullName }, ...r, subject: `[تجربة] ${r.subject}`, templateKey: "campaign_test" });
  await logAction({ actorType: "user", actorId: staff.userId, action: "campaign.test_sent", entity: "campaigns", entityId: id, after: { to: email, status: res.status } });
  if (res.status === "failed") throw new CampaignError("تعذّر إرسال التجربة.");
  return res.status === "mocked" ? `هذا عنوان تجريبي؛ سُجّلت التجربة بدون إرسال. جرّب بريدك الحقيقي.` : `أُرسلت التجربة إلى ${email}.`;
}

// ---------- sending ----------

async function sentToday(): Promise<number> {
  const midnight = new Date(`${new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10)}T00:00:00+03:00`).toISOString();
  const { count } = await adminDb().from("email_log").select("id", { count: "exact", head: true }).eq("status", "sent").gte("created_at", midnight);
  return count ?? 0;
}

/**
 * Send now or schedule. The caller passes the recipient count it showed the user; the audience is resolved again and
 * the send only proceeds if both match (SAFETY: no sending to an audience nobody saw).
 */
export async function launchCampaign(staff: Staff, id: string, confirmedCount: number, scheduleAt: string | null): Promise<string> {
  const c = await getCampaign(id);
  if (!c) throw new CampaignError("الحملة غير موجودة.");
  if (c.status !== "draft") throw new CampaignError("هذه الحملة أُرسلت أو جُدولت مسبقاً.");
  const audience = await resolveSegment(c.segment);
  if (!confirmationMatches(audience.length, confirmedCount)) throw new CampaignError(`عدد المستلمين تغيّر (${audience.length}). راجع العدد وأكّد مرة ثانية.`);

  if (scheduleAt) {
    const at = new Date(scheduleAt);
    if (Number.isNaN(at.getTime()) || at.getTime() < Date.now() + 60_000) throw new CampaignError("اختر وقتاً في المستقبل.");
    await adminDb().from("campaigns").update({ status: "scheduled", scheduled_at: at.toISOString() }).eq("id", id).eq("status", "draft");
    await logAction({ actorType: "user", actorId: staff.userId, action: "campaign.scheduled", entity: "campaigns", entityId: id, after: { at: at.toISOString(), recipients: audience.length } });
    return `جُدولت الحملة لـ ${audience.length} مستلم.`;
  }
  await startSending(id, audience, staff.userId);
  const s = await processCampaign(id);
  return `بدأ الإرسال: ${s.sent} أُرسل، ${s.demo} تجريبي لم يُرسل${s.deferred ? `، ${s.deferred} مؤجّل لحد الإرسال اليومي` : ""}${s.failed ? `، ${s.failed} فشل` : ""}.`;
}

async function startSending(id: string, audience: Recipient[], actor: string | null) {
  const db = adminDb();
  const { data: claimed } = await db.from("campaigns").update({ status: "sending" }).eq("id", id).in("status", ["draft", "scheduled"]).select("id");
  if (!claimed?.length) throw new CampaignError("الحملة قيد الإرسال مسبقاً.");
  for (let i = 0; i < audience.length; i += 500) {
    const { error } = await db
      .from("campaign_recipients")
      .insert(audience.slice(i, i + 500).map((r) => ({ campaign_id: id, email: r.email, name: r.name, member_id: r.member_id })));
    if (error) throw new Error(`recipients: ${error.message}`);
  }
  await logAction({ actorType: actor ? "user" : "system", actorId: actor, action: "campaign.sending", entity: "campaigns", entityId: id, after: { recipients: audience.length } });
}

/** One sending pass: demo → «تجريبي», real → Brevo within today's allowance, the rest deferred. */
export async function processCampaign(id: string) {
  const db = adminDb();
  const c = await getCampaign(id);
  if (!c || c.status !== "sending") return statsOf([]);
  const { data: queued } = await db.from("campaign_recipients").select("id, email, name, token").eq("campaign_id", id).in("status", ["queued", "deferred"]).limit(5000);
  const plan = planBatch(queued ?? [], remainingAllowance(env.brevoDailyLimit(), await sentToday()), isDemoAddress);
  const now = new Date().toISOString();
  if (plan.demo.length) await db.from("campaign_recipients").update({ status: "demo", sent_at: now }).in("id", plan.demo.map((r) => r.id));
  if (plan.defer.length) await db.from("campaign_recipients").update({ status: "deferred" }).in("id", plan.defer.map((r) => r.id));
  for (const r of plan.send) {
    const email = await render(c, r.name ?? "", r.token);
    const res = await sendEmail({ to: { email: r.email, name: r.name ?? undefined }, ...email, templateKey: "campaign" });
    await db
      .from("campaign_recipients")
      .update(res.status === "failed" ? { status: "failed", error: res.error?.slice(0, 300) ?? null } : { status: "sent", sent_at: new Date().toISOString() })
      .eq("id", r.id);
  }
  const stats = statsOf(await recipientsOf(id));
  const done = stats.queued === 0 && stats.deferred === 0;
  await db.from("campaigns").update({ stats, ...(done ? { status: "sent", sent_at: new Date().toISOString() } : {}) }).eq("id", id);
  if (done) await logAction({ actorType: "system", action: "campaign.sent", entity: "campaigns", entityId: id, after: stats });
  return stats;
}

export async function cancelCampaign(staff: Staff, id: string): Promise<void> {
  const { data } = await adminDb().from("campaigns").update({ status: "cancelled" }).eq("id", id).in("status", ["draft", "scheduled"]).select("id");
  if (!data?.length) throw new CampaignError("لا يمكن إلغاء حملة بدأ إرسالها.");
  await logAction({ actorType: "user", actorId: staff.userId, action: "campaign.cancelled", entity: "campaigns", entityId: id });
}

/** Jobs loop: start due scheduled campaigns; continue campaigns that were deferred by the daily limit. */
export async function campaignsJob(now = new Date()): Promise<void> {
  const db = adminDb();
  const { data: due } = await db.from("campaigns").select("id, segment").eq("status", "scheduled").lte("scheduled_at", now.toISOString()).limit(10);
  for (const c of due ?? []) {
    try {
      await startSending(c.id as string, await resolveSegment(c.segment as Segment), null);
    } catch (e) {
      if (!(e instanceof CampaignError)) throw e;
    }
  }
  const { data: sending } = await db.from("campaigns").select("id").eq("status", "sending").limit(10);
  for (const c of sending ?? []) await processCampaign(c.id as string);
}

/** /c/<token>: record the click (the «acted» signal) and return the destination. */
export async function recordClick(token: string): Promise<string | null> {
  if (!/^[0-9a-f-]{36}$/i.test(token)) return null;
  const db = adminDb();
  const { data } = await db.from("campaign_recipients").select("id, campaign_id, clicked_at").eq("token", token).maybeSingle();
  if (!data) return null;
  const { data: c } = await db.from("campaigns").select("cta_url").eq("id", data.campaign_id).maybeSingle();
  if (!data.clicked_at) await db.from("campaign_recipients").update({ clicked_at: new Date().toISOString() }).eq("id", data.id);
  return (c?.cta_url as string | null) ?? null;
}

// ---------- announcements ----------

export type Announcement = { id: string; text: string; tone: "info" | "success" | "warning"; link_url: string | null; active: boolean; ends_at: string | null; created_at: string };

export async function activeAnnouncements(): Promise<Announcement[]> {
  const { data } = await adminDb().from("announcements").select("id, text, tone, link_url, active, ends_at, created_at").eq("active", true).order("created_at", { ascending: false }).limit(5);
  const now = Date.now();
  return ((data ?? []) as Announcement[]).filter((a) => !a.ends_at || Date.parse(a.ends_at) > now);
}

export async function listAnnouncements(): Promise<Announcement[]> {
  const { data } = await adminDb().from("announcements").select("id, text, tone, link_url, active, ends_at, created_at").order("created_at", { ascending: false }).limit(50);
  return (data ?? []) as Announcement[];
}

export async function createAnnouncement(staff: Staff, text: string, tone: Announcement["tone"], linkUrl: string | null, days: number | null): Promise<void> {
  const t = text.trim();
  if (t.length < 3 || t.length > 300) throw new CampaignError("نص الإعلان بين 3 و300 حرف.");
  if (linkUrl && !/^(https?:\/\/|\/)/.test(linkUrl)) throw new CampaignError("الرابط يبدأ بـ https:// أو /");
  const ends = days ? new Date(Date.now() + days * 86400_000).toISOString() : null;
  const { data, error } = await adminDb().from("announcements").insert({ text: t, tone, link_url: linkUrl || null, ends_at: ends, created_by: staff.userId }).select("id").single();
  if (error || !data) throw new CampaignError("تعذّر حفظ الإعلان.");
  await logAction({ actorType: "user", actorId: staff.userId, action: "announcement.created", entity: "announcements", entityId: data.id, after: { text: t, tone, ends } });
}

export async function setAnnouncementActive(staff: Staff, id: string, active: boolean): Promise<void> {
  await adminDb().from("announcements").update({ active }).eq("id", id);
  await logAction({ actorType: "user", actorId: staff.userId, action: active ? "announcement.activated" : "announcement.deactivated", entity: "announcements", entityId: id });
}
