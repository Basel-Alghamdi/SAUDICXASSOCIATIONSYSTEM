import { canSeeAllTickets, getCurrentStaff } from "@/lib/auth";
import { adminDb } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/** Resolves T-0007 → ticket id, if the caller may see it (own ticket, or admin/tech reviewer). */
export async function GET(_req: Request, ctx: { params: Promise<{ number: string }> }) {
  const staff = await getCurrentStaff();
  if (!staff) return Response.json({ error: "unauthorized" }, { status: 401 });
  const { number } = await ctx.params;
  const n = Number(String(number).replace(/\D/g, ""));
  if (!n) return Response.json({ error: "not_found" }, { status: 404 });
  const { data } = await adminDb().from("tickets").select("id, requester_id").eq("number", n).maybeSingle();
  if (!data || (data.requester_id !== staff.userId && !canSeeAllTickets(staff))) return Response.json({ error: "not_found" }, { status: 404 });
  return Response.json({ id: data.id });
}
