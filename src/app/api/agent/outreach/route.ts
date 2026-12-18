import { canSeeMembers, getCurrentStaff } from "@/lib/auth";
import { adminDb } from "@/lib/supabase/admin";
import { searchFilter } from "@/features/members/register";
import { MonitoringError, inviteToNextEvent, nextMatchingEvent, sendPersonalEmail } from "@/features/monitoring/service";

export const dynamic = "force-dynamic";

/**
 * «مدار» contacts one member: invite to the next open event, or a personal email.
 * Without `confirmed` nothing is sent: it returns who would get what, so the assistant can ask first.
 */
export async function POST(req: Request) {
  const staff = await getCurrentStaff();
  if (!staff) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (!canSeeMembers(staff)) return Response.json({ error: "التواصل مع الأعضاء ليس ضمن صلاحياتك." }, { status: 403 });
  const b = (await req.json().catch(() => ({}))) as { member?: string; membership_id?: string; kind?: string; subject?: string; message?: string; confirmed?: boolean };
  const kind = b.kind === "email" ? "email" : "invite";

  const db = adminDb();
  let rows: { membership_id: string; holder_name: string; plan_name_ar: string; register_status: string; is_demo: boolean }[] = [];
  if (b.membership_id) {
    const { data } = await db.from("membership_register").select("membership_id, holder_name, plan_name_ar, register_status, is_demo").eq("membership_id", b.membership_id).limit(1);
    rows = data ?? [];
  } else {
    const f = searchFilter(String(b.member ?? ""));
    if (!f) return Response.json({ error: "اذكر اسم العضو." }, { status: 400 });
    const { data } = await db.from("membership_register").select("membership_id, holder_name, plan_name_ar, register_status, is_demo").or(f).limit(5);
    rows = data ?? [];
  }
  if (!rows.length) return Response.json({ error: "ما لقيت عضو بهذا الاسم." }, { status: 404 });
  if (rows.length > 1 && !b.membership_id) {
    return Response.json({ choices: rows.map((r) => ({ membership_id: r.membership_id, name: r.holder_name, plan: r.plan_name_ar })) });
  }
  const m = rows[0];

  if (b.confirmed !== true) {
    if (kind === "invite") {
      const ev = await nextMatchingEvent(["active", "expiring"].includes(m.register_status));
      if (!ev) return Response.json({ error: "ما فيه فعالية قادمة مفتوحة للتسجيل الآن." }, { status: 409 });
      return Response.json({ preview: true, membership_id: m.membership_id, name: m.holder_name, demo: m.is_demo, event: ev.title });
    }
    if (String(b.subject ?? "").trim().length < 3 || String(b.message ?? "").trim().length < 5) return Response.json({ error: "اتفق مع المستخدم على عنوان ونص الرسالة." }, { status: 400 });
    return Response.json({ preview: true, membership_id: m.membership_id, name: m.holder_name, demo: m.is_demo });
  }

  try {
    const result = kind === "invite" ? await inviteToNextEvent(staff, m.membership_id) : await sendPersonalEmail(staff, m.membership_id, String(b.subject ?? ""), String(b.message ?? ""));
    return Response.json({ result });
  } catch (e) {
    if (e instanceof MonitoringError) return Response.json({ error: e.userMessage }, { status: 400 });
    console.error("[agent outreach]", e);
    return Response.json({ error: "حدث خطأ غير متوقع." }, { status: 500 });
  }
}
