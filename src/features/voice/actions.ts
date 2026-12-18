// What «مدار» can do (admins), beyond reading: email anyone, email a group, post an announcement,
// approve/reject a membership application. Every action has a preview (nothing happens) and a confirmed run.
// Reuses the existing services, so role checks, the demo-address rule, Brevo limits and the audit log all apply.
import "server-only";
import { adminDb } from "@/lib/supabase/admin";
import { logAction } from "@/lib/audit";
import type { Staff } from "@/lib/auth";
import { renderEmail, sendEmail } from "@/lib/integrations/email";
import { searchFilter } from "@/features/members/register";
import { CampaignError, audienceSummary, createAnnouncement, createCampaign, launchCampaign } from "@/features/campaigns/service";
import { CampaignSchema, SEGMENT_TYPES, confirmationMatches, type Segment } from "@/features/campaigns/model";
import { APPLICATION_STATUS } from "@/features/membership/journey";
import { JourneyError, approveApplication, boardApproveApplication, rejectApplication } from "@/features/membership/service";
import { bestMatches } from "./agentEvents";
import { AUDIENCES, EMAIL_RE, type Audience } from "./actionsModel";

export class ActError extends Error {}

/** Arabic message for errors the services raise on purpose; anything else is unexpected. */
export function userError(e: unknown): string | null {
  if (e instanceof ActError || e instanceof CampaignError || e instanceof JourneyError) return e.message;
  return null;
}

// ---------- email one person (address or member name) ----------

export async function resolveRecipient(to: string): Promise<{ email: string; name: string }> {
  const q = to.trim();
  if (EMAIL_RE.test(q)) {
    const { data } = await adminDb().from("membership_register").select("holder_name").ilike("holder_email", q).limit(1);
    return { email: q.toLowerCase(), name: data?.[0]?.holder_name ?? "" };
  }
  const f = searchFilter(q);
  if (!f) throw new ActError("اذكر اسم المستلم أو إيميله.");
  const { data } = await adminDb().from("membership_register").select("holder_name, holder_email").or(f).limit(5);
  const rows = data ?? [];
  if (!rows.length) throw new ActError(`ما لقيت عضو باسم «${q}». اطلب الإيميل مباشرة.`);
  const exact = rows.filter((r) => r.holder_name === q);
  const pick = exact.length === 1 ? exact[0] : rows.length === 1 ? rows[0] : null;
  if (!pick) throw new ActError(`فيه أكثر من عضو بهذا الاسم: ${rows.map((r) => r.holder_name).join("، ")}. اسأل المستخدم أي واحد.`);
  return { email: pick.holder_email, name: pick.holder_name };
}

export async function sendDirectEmail(staff: Staff, to: { email: string; name: string }, subject: string, message: string): Promise<string> {
  if (subject.trim().length < 3 || message.trim().length < 5) throw new ActError("اتفق مع المستخدم على عنوان ونص الرسالة.");
  // The template opens with «أهلاً {{name}}،»: «أهلاً بك،» when the address isn't a member.
  const email = await renderEmail("member_personal", { name: to.name || "بك", subject: subject.trim(), body: message.trim() });
  const r = await sendEmail({ to: { email: to.email, name: to.name || undefined }, ...email, templateKey: "member_personal" });
  await logAction({ actorType: "user", actorId: staff.userId, action: "agent.email_sent", entity: "email_log", after: { to: to.email, subject, status: r.status } });
  if (r.status === "failed") throw new ActError("تعذّر الإرسال الآن. حاول بعد شوي.");
  return r.status === "mocked" ? `سُجّلت الرسالة لـ ${to.name || to.email} (عنوان تجريبي، لم يُرسل إيميل فعلي).` : `أُرسل الإيميل إلى ${to.name || to.email}.`;
}

// ---------- email a group (campaign) ----------

export async function segmentFor(audience: Audience, plan?: string, eventName?: string): Promise<{ segment: Segment; label: string }> {
  const db = adminDb();
  if (audience === "plan") {
    const { data } = await db.from("membership_plans").select("code, name_ar");
    const p = (data ?? []).find((x) => x.name_ar === plan?.trim() || x.code === plan?.trim().toUpperCase()) ?? (data ?? []).find((x) => plan && x.name_ar.includes(plan.trim()));
    if (!p) throw new ActError(`ما لقيت نوع عضوية «${plan ?? ""}». الأنواع: ${(data ?? []).map((x) => x.name_ar).join("، ")}.`);
    return { segment: { type: "plan", plan_code: p.code }, label: `أعضاء «${p.name_ar}» الفاعلين` };
  }
  if (audience === "event_attendees") {
    const { data } = await db.from("events").select("id, title, starts_at").order("starts_at", { ascending: false }).limit(500);
    const ev = bestMatches(eventName ?? "", data ?? [])[0];
    if (!ev) throw new ActError("ما لقيت الفعالية. اسأل المستخدم عن اسمها.");
    return { segment: { type: "event_attendees", event_id: ev.id }, label: `حضور «${ev.title}»` };
  }
  return { segment: { type: audience }, label: AUDIENCES[audience] ?? SEGMENT_TYPES[audience] };
}

export async function previewCampaign(seg: Segment) {
  return audienceSummary(seg);
}

export async function sendCampaign(staff: Staff, seg: Segment, subject: string, message: string, confirmCount: number): Promise<string> {
  const parsed = CampaignSchema.safeParse({ subject, body: message, segment: seg });
  if (!parsed.success) throw new ActError(parsed.error.issues[0]?.message ?? "تأكد من العنوان والنص.");
  // Check the audience before saving anything, so a changed count doesn't leave a stray draft behind.
  const now = await audienceSummary(seg);
  if (!confirmationMatches(now.total, confirmCount)) throw new ActError(`عدد المستلمين تغيّر إلى ${now.total}. اعرض المعاينة من جديد واسأل المستخدم مرة ثانية.`);
  const id = await createCampaign(staff, parsed.data);
  return launchCampaign(staff, id, confirmCount, null);
}

// ---------- announcement ----------

export async function postAnnouncement(staff: Staff, text: string, tone: "info" | "success" | "warning", days: number | null): Promise<string> {
  await createAnnouncement(staff, text, tone, null, days);
  return `نُشر الإعلان في أعلى صفحات المنصة${days ? ` لمدة ${days} يوم` : ""}.`;
}

// ---------- membership applications ----------

export async function findApplication(name: string) {
  const q = name.trim();
  const { data } = await adminDb()
    .from("applications")
    .select("id, applicant_name, status, kind, membership_plans(name_ar, price_sar)")
    .in("status", ["submitted", "under_review", "awaiting_board"])
    .ilike("applicant_name", `%${q.replace(/[%_,()]/g, " ").trim()}%`)
    .limit(5);
  const rows = (data ?? []) as unknown as { id: string; applicant_name: string; status: string; kind: string; membership_plans: { name_ar: string; price_sar: number | null } | null }[];
  if (!rows.length) throw new ActError(`ما لقيت طلب عضوية مفتوح باسم «${q}».`);
  if (rows.length > 1 && !rows.some((r) => r.applicant_name === q)) throw new ActError(`فيه أكثر من طلب: ${rows.map((r) => r.applicant_name).join("، ")}. اسأل المستخدم أي واحد.`);
  const r = rows.find((x) => x.applicant_name === q) ?? rows[0];
  return {
    id: r.id,
    name: r.applicant_name,
    plan: r.membership_plans?.name_ar ?? "",
    negotiated: r.membership_plans?.price_sar === null,
    rawStatus: r.status,
    status: APPLICATION_STATUS[r.status]?.label ?? r.status,
    kind: r.kind,
  };
}

export async function decideApplication(staff: Staff, id: string, decision: "approve" | "reject", reason: string, rawStatus: string): Promise<string> {
  if (decision === "reject") {
    await rejectApplication(staff, id, reason);
    return "تم الاعتذار عن الطلب، ووصل صاحبه إيميل بالسبب.";
  }
  if (rawStatus === "awaiting_board") {
    await boardApproveApplication(staff, id);
    return "تمت موافقة المجلس، ووصل صاحب الطلب رابط الدفع.";
  }
  const app = await approveApplication(staff, id);
  return app?.status === "awaiting_board" ? "تمت المراجعة، والطلب الحين بانتظار موافقة المجلس." : "تم قبول الطلب، ووصل صاحبه رابط الدفع.";
}
