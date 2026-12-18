import { getCurrentStaff } from "@/lib/auth";
import { createUserClient } from "@/lib/supabase/server";
import { userLabel } from "@/features/tickets/labels";
import { formatTicketNumber, type TicketStatus } from "@/features/tickets/state";

export const dynamic = "force-dynamic";

/** The caller's own requests with user-facing labels only (RLS applies). */
export async function GET() {
  const staff = await getCurrentStaff();
  if (!staff) return Response.json({ error: "unauthorized" }, { status: 401 });
  const { data } = await (await createUserClient())
    .from("tickets")
    .select("number, title, status")
    .eq("requester_id", staff.userId)
    .order("created_at", { ascending: false })
    .limit(10);
  return Response.json(
    (data ?? []).map((t) => ({ number: formatTicketNumber(t.number), title: t.title, label: userLabel(t.status as TicketStatus).label })),
  );
}
