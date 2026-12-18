import { getCurrentStaff } from "@/lib/auth";
import { adminDb } from "@/lib/supabase/admin";
import { formatTicketNumber } from "@/features/tickets/state";

export const dynamic = "force-dynamic";

/** Admins only: requests waiting for approval. */
export async function GET() {
  const staff = await getCurrentStaff();
  if (!staff) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (staff.role !== "admin") return Response.json({ error: "هذه القائمة للمسؤولين فقط." }, { status: 403 });
  const db = adminDb();
  const { data } = await db.from("tickets").select("number, title, ai_summary_ar, requester_id").eq("status", "awaiting_approval").order("created_at").limit(10);
  const ids = [...new Set((data ?? []).map((t) => t.requester_id))];
  const { data: people } = ids.length ? await db.from("staff_profiles").select("user_id, full_name").in("user_id", ids) : { data: [] };
  const names = new Map((people ?? []).map((p) => [p.user_id, p.full_name]));
  return Response.json(
    (data ?? []).map((t) => ({ number: formatTicketNumber(t.number), title: t.title, requester: names.get(t.requester_id) ?? "", summary: t.ai_summary_ar ?? "" })),
  );
}
