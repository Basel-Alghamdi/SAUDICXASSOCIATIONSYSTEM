import { getCurrentStaff } from "@/lib/auth";
import { adminDb } from "@/lib/supabase/admin";
import { EVENT_KINDS, EventFormSchema, attendanceRate, formatEventDate } from "@/features/events/model";
import { EventError, createEvent, eventUrl } from "@/features/events/service";
import { bestMatches } from "@/features/voice/agentEvents";

export const dynamic = "force-dynamic";

async function admin() {
  const s = await getCurrentStaff();
  if (!s) return { error: Response.json({ error: "unauthorized" }, { status: 401 }) };
  if (s.role !== "admin") return { error: Response.json({ error: "هذه الأداة للمسؤولين فقط." }, { status: 403 }) };
  return { staff: s };
}

/** «كم حضر X؟» — find events by (spoken) title and return attendance. */
export async function GET(req: Request) {
  const a = await admin();
  if (a.error) return a.error;
  const q = new URL(req.url).searchParams.get("q") ?? "";
  const db = adminDb();
  const { data: events } = await db.from("events").select("id, title, kind, starts_at, capacity").order("starts_at", { ascending: false }).limit(500);
  const matches = bestMatches(q, events ?? []);
  const out = [];
  for (const e of matches) {
    const { data: regs } = await db.from("event_registrations").select("status, checked_in_at").eq("event_id", e.id);
    const accepted = (regs ?? []).filter((r) => r.status === "accepted");
    const attended = accepted.filter((r) => r.checked_in_at).length;
    out.push({
      id: e.id,
      title: e.title,
      kind: EVENT_KINDS[e.kind as keyof typeof EVENT_KINDS],
      date: formatEventDate(e.starts_at),
      past: Date.parse(e.starts_at) < Date.now(),
      registered: (regs ?? []).length,
      accepted: accepted.length,
      attended,
      rate: attendanceRate(accepted.length, attended),
    });
  }
  return Response.json(out);
}

/** Create an event. Refused unless `confirmed: true` (the agent must read the summary back and get a clear yes). */
export async function POST(req: Request) {
  const a = await admin();
  if (a.error) return a.error;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  if (body.confirmed !== true) return Response.json({ error: "لازم تأكيد المستخدم قبل إنشاء الفعالية." }, { status: 400 });
  const parsed = EventFormSchema.safeParse({
    kind: body.kind ?? "event",
    title: body.title,
    description: body.description ?? "",
    date: body.date,
    time: body.time ?? "18:00",
    duration_hours: String(body.duration_hours ?? "2"),
    mode: body.mode ?? "in_person",
    location: body.location ?? "",
    online_url: body.online_url ?? "",
    capacity: body.capacity ? String(body.capacity) : "",
    cpd_hours: String(body.cpd_hours ?? "0"),
    registration_open: true,
    audience: body.audience === "members" ? "members" : "public",
    auto_accept: body.auto_accept !== false,
  });
  if (!parsed.success) return Response.json({ error: parsed.error.issues.map((i) => i.message).join("، ") }, { status: 400 });
  try {
    const ev = await createEvent(a.staff!, parsed.data);
    return Response.json({ id: ev.id, title: ev.title, url: eventUrl(ev), date: formatEventDate(ev.starts_at) });
  } catch (e) {
    return Response.json({ error: e instanceof EventError ? e.userMessage : "تعذّر إنشاء الفعالية." }, { status: 500 });
  }
}
