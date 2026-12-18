// Members' «مدار»: what it may read. Public facts for anyone (plans, upcoming events); a member's own record only
// for a verified email (see otp.ts). Short Arabic text, like the staff lookup.
import "server-only";
import { createHmac } from "node:crypto";
import { adminDb } from "@/lib/supabase/admin";
import { env } from "@/lib/env";
import { upcomingPublicEvents } from "@/features/events/service";
import { formatEventDate, placeLabel } from "@/features/events/model";
import { isDemoAddress } from "@/lib/integrations/emailFormat";

/** HMAC key for codes and sessions: MEMBER_OTP_SECRET, or one derived from the service key (never sent anywhere). */
export function memberSecret(): string {
  const own = process.env.MEMBER_OTP_SECRET;
  if (own) return own;
  const base = env.supabaseServiceRoleKey();
  if (!base) throw new Error("no secret for member verification");
  return createHmac("sha256", base).update("madar-member-otp-v1").digest("base64url");
}

const STATUS: Record<string, string> = { active: "سارية", expiring: "سارية وتنتهي قريباً", expired: "منتهية", pending: "بانتظار التفعيل", cancelled: "ملغاة" };
const REG: Record<string, string> = { accepted: "مقبول", pending: "بانتظار المراجعة", waitlisted: "قائمة الانتظار", declined: "معتذر عنه", cancelled: "ملغى" };
const sar = (v: number) => `${Math.round(v).toLocaleString("en-US")} ريال`;
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
const today = () => new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);

type Holder = { membership_id: string; membership_number: string | null; plan_name_ar: string; register_status: string; ends_at: string | null; holder_name: string; is_demo: boolean };

async function holdersOf(email: string): Promise<Holder[]> {
  const { data } = await adminDb()
    .from("membership_register")
    .select("membership_id, membership_number, plan_name_ar, register_status, ends_at, holder_name, is_demo")
    .ilike("holder_email", email)
    .order("ends_at", { ascending: false, nullsFirst: false })
    .limit(5);
  return (data ?? []) as Holder[];
}

/** Whether this email belongs to a member (any membership), and whether it is a demo address that can't get mail. */
export async function memberByEmail(email: string): Promise<{ found: boolean; name: string | null; demo: boolean }> {
  const rows = await holdersOf(email);
  return { found: rows.length > 0, name: rows[0]?.holder_name ?? null, demo: isDemoAddress(email) || rows.some((r) => r.is_demo) };
}

/** The verified member's own record: memberships, renewal link, upcoming registrations. */
export async function myMembershipText(email: string): Promise<string> {
  const rows = await holdersOf(email);
  if (!rows.length) return "ما لقيت عضوية مرتبطة بهذا البريد. إذا انضممت ببريد ثاني تحقق به، أو تواصل مع الجمعية على pr@cxa.sa.";
  const t = today();
  const lines = [`صاحب العضوية: ${rows[0].holder_name}.`];
  for (const r of rows) {
    const left = r.ends_at ? daysBetween(t, r.ends_at) : null;
    const when = r.ends_at ? (left !== null && left >= 0 ? `تنتهي ${r.ends_at} (بعد ${left} يوم)` : `انتهت ${r.ends_at}`) : "بدون تاريخ انتهاء";
    const renew = ["expiring", "expired"].includes(r.register_status) ? ` رابط التجديد: ${env.appBaseUrl()}/join/renew/${r.membership_id}` : "";
    lines.push(`- عضوية ${r.plan_name_ar} رقم ${r.membership_number ?? "—"}: ${STATUS[r.register_status] ?? r.register_status}، ${when}.${renew}`);
  }
  const { data: regs } = await adminDb()
    .from("event_registrations")
    .select("status, events(title, starts_at)")
    .ilike("email", email)
    .order("created_at", { ascending: false })
    .limit(20);
  const upcoming = (regs ?? [])
    .map((x) => ({ status: x.status as string, ev: (Array.isArray(x.events) ? x.events[0] : x.events) as { title: string; starts_at: string } | null }))
    .filter((x) => x.ev && x.ev.starts_at >= new Date().toISOString())
    .slice(0, 5);
  lines.push(upcoming.length ? `تسجيلاته في الفعاليات القادمة: ${upcoming.map((x) => `«${x.ev!.title}» ${formatEventDate(x.ev!.starts_at)} (${REG[x.status] ?? x.status})`).join("، ")}.` : "ما عنده تسجيل في فعاليات قادمة.");
  return lines.join("\n");
}

/** Public facts: membership plans (prices, benefits, how to apply) or upcoming events. */
export async function publicInfo(topic: string): Promise<string> {
  if (topic === "plans") {
    const { data } = await adminDb().from("membership_plans").select("code, name_ar, kind, price_sar, duration_months, benefits, requires_board_approval").eq("active", true);
    const plans = (data ?? []).sort((a, b) => (a.kind === b.kind ? Number(a.price_sar ?? 1e9) - Number(b.price_sar ?? 1e9) : a.kind === "individual" ? -1 : 1));
    return plans
      .map((p) => {
        const price = p.price_sar === null ? "السعر بعد الاتفاق" : `${sar(Number(p.price_sar))} لكل ${p.duration_months ?? 12} شهر`;
        const who = p.kind === "organization" ? "للمنشآت" : "للأفراد";
        const board = p.requires_board_approval ? " · تتطلب موافقة مجلس الإدارة" : "";
        const benefits = Array.isArray(p.benefits) ? (p.benefits as string[]).join("؛ ") : "";
        return `- ${p.name_ar} (${who}): ${price}${board}. المزايا: ${benefits}. صفحة التقديم: /join/apply/${p.code}`;
      })
      .join("\n");
  }
  if (topic === "events") {
    const events = await upcomingPublicEvents();
    if (!events.length) return "ما فيه فعاليات قادمة منشورة حالياً.";
    return events
      .slice(0, 10)
      .map((e) => `- «${e.title}»: ${formatEventDate(e.starts_at)}، ${placeLabel(e)}${e.registration_open ? "" : " (التسجيل مغلق)"}. صفحتها: /events/${e.slug}`)
      .join("\n");
  }
  return "موضوع غير معروف.";
}
