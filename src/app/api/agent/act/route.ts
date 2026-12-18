import { getCurrentStaff } from "@/lib/auth";
import { approvalBlocker, isAction, isAudience, daysOf, toneOf } from "@/features/voice/actionsModel";
import {
  decideApplication, findApplication, postAnnouncement, previewCampaign, resolveRecipient, segmentFor, sendCampaign, sendDirectEmail, userError,
} from "@/features/voice/actions";

export const dynamic = "force-dynamic";

type Body = {
  action?: string;
  confirmed?: boolean;
  // email
  to?: string;
  subject?: string;
  message?: string;
  // campaign
  audience?: string;
  plan?: string;
  event_name?: string;
  confirm_count?: number;
  // announcement
  text?: string;
  tone?: string;
  days?: number;
  // application
  applicant?: string;
  decision?: string;
  reason?: string;
};

/**
 * «مدار» actions for admins. Without `confirmed` nothing happens: the response says exactly what would happen,
 * so the assistant can read it to the user and ask. With `confirmed` the action runs through the normal services.
 */
export async function POST(req: Request) {
  const staff = await getCurrentStaff();
  if (!staff) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (staff.role !== "admin") return Response.json({ error: "هذا الإجراء للمسؤولين فقط." }, { status: 403 });
  const b = (await req.json().catch(() => ({}))) as Body;
  if (!isAction(b.action)) return Response.json({ error: "إجراء غير معروف." }, { status: 400 });
  const go = b.confirmed === true;
  const subject = String(b.subject ?? "").trim();
  const message = String(b.message ?? "").trim();

  try {
    switch (b.action) {
      case "email": {
        const to = await resolveRecipient(String(b.to ?? ""));
        if (!go) {
          if (subject.length < 3 || message.length < 5) return Response.json({ error: "اتفق مع المستخدم على عنوان ونص الرسالة." }, { status: 400 });
          return Response.json({ preview: true, summary: `إيميل إلى ${to.name ? `${to.name} (${to.email})` : to.email} بعنوان «${subject}».` });
        }
        return Response.json({ result: await sendDirectEmail(staff, to, subject, message) });
      }
      case "campaign": {
        if (!isAudience(b.audience)) return Response.json({ error: "حدد المستلمين: all_active, expiring, high_risk, plan, event_attendees." }, { status: 400 });
        const { segment, label } = await segmentFor(b.audience, b.plan, b.event_name);
        if (!go) {
          if (subject.length < 3 || message.length < 5) return Response.json({ error: "اتفق مع المستخدم على عنوان ونص الرسالة." }, { status: 400 });
          const s = await previewCampaign(segment);
          if (!s.total) return Response.json({ error: `ما فيه أحد ضمن «${label}».` }, { status: 409 });
          return Response.json({ preview: true, count: s.total, summary: `حملة إلى ${label}: ${s.total} مستلم${s.demo ? ` (منهم ${s.demo} عناوين تجريبية لا يُرسل لها)` : ""}، بعنوان «${subject}».` });
        }
        return Response.json({ result: await sendCampaign(staff, segment, subject, message, Number(b.confirm_count)) });
      }
      case "announcement": {
        const text = String(b.text ?? "").trim();
        const days = daysOf(b.days);
        if (!go) {
          if (text.length < 3 || text.length > 300) return Response.json({ error: "نص الإعلان بين 3 و300 حرف." }, { status: 400 });
          return Response.json({ preview: true, summary: `إعلان في أعلى صفحات المنصة${days ? ` لمدة ${days} يوم` : ""}: «${text}».` });
        }
        return Response.json({ result: await postAnnouncement(staff, text, toneOf(b.tone), days) });
      }
      case "application": {
        const decision = b.decision === "reject" ? "reject" : "approve";
        const app = await findApplication(String(b.applicant ?? ""));
        if (decision === "reject" && String(b.reason ?? "").trim().length < 3) return Response.json({ error: "اسأل المستخدم عن سبب الاعتذار." }, { status: 400 });
        const blocker = decision === "approve" ? approvalBlocker(app) : null;
        if (blocker) return Response.json({ error: blocker }, { status: 409 });
        if (!go) {
          const what = decision === "reject" ? "اعتذار عن" : app.rawStatus === "awaiting_board" ? "موافقة المجلس على" : "قبول";
          return Response.json({ preview: true, summary: `${what} طلب ${app.name} (${app.plan}${app.kind === "renewal" ? "، تجديد" : ""}) — حالته الآن: ${app.status}.` });
        }
        return Response.json({ result: await decideApplication(staff, app.id, decision, String(b.reason ?? ""), app.rawStatus) });
      }
    }
  } catch (e) {
    const msg = userError(e);
    if (msg) return Response.json({ error: msg }, { status: 400 });
    console.error("[agent act]", b.action, e);
    return Response.json({ error: "حدث خطأ غير متوقع." }, { status: 500 });
  }
}
