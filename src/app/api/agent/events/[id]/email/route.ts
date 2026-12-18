import { getCurrentStaff } from "@/lib/auth";
import { getEvent } from "@/features/events/service";
import { CampaignError, audienceSummary, createCampaign, launchCampaign } from "@/features/campaigns/service";
import { CampaignSchema } from "@/features/campaigns/model";

export const dynamic = "force-dynamic";

/**
 * Email the attendees of an event.
 * Without `confirm_count`: returns the audience size only (nothing is sent).
 * With `confirm_count` equal to the current audience size: creates the campaign and sends it (demo addresses skipped).
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const staff = await getCurrentStaff();
  if (!staff) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (staff.role !== "admin") return Response.json({ error: "هذه الأداة للمسؤولين فقط." }, { status: 403 });
  const { id } = await ctx.params;
  const ev = await getEvent(id);
  if (!ev) return Response.json({ error: "الفعالية غير موجودة." }, { status: 404 });
  const body = (await req.json().catch(() => ({}))) as { subject?: string; message?: string; confirm_count?: number };
  const segment = { type: "event_attendees" as const, event_id: id };
  const audience = await audienceSummary(segment);
  if (body.confirm_count === undefined || body.confirm_count === null) {
    return Response.json({ preview: true, event: ev.title, total: audience.total, real: audience.real, demo: audience.demo });
  }
  const parsed = CampaignSchema.safeParse({ subject: body.subject || `من جمعية تجربة العميل: ${ev.title}`, body: body.message ?? "", segment });
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "اكتب نص الرسالة." }, { status: 400 });
  try {
    const campaignId = await createCampaign(staff, parsed.data);
    const result = await launchCampaign(staff, campaignId, Number(body.confirm_count), null);
    return Response.json({ sent: true, campaignId, result });
  } catch (e) {
    return Response.json({ error: e instanceof CampaignError ? e.userMessage : "تعذّر الإرسال." }, { status: 400 });
  }
}
