import { canSeeAllTickets, getCurrentStaff } from "@/lib/auth";
import { getTicket } from "@/features/tickets/repo";
import { progressStep, userLabel } from "@/features/tickets/labels";

export const dynamic = "force-dynamic";

/** Polled by the ticket page for live progress. Requesters get only the user-facing label. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const staff = await getCurrentStaff();
  if (!staff) return Response.json({ error: "unauthorized" }, { status: 401 });
  const ticket = await getTicket(id).catch(() => null);
  if (!ticket || (ticket.requester_id !== staff.userId && !canSeeAllTickets(staff))) {
    return Response.json({ error: "not_found" }, { status: 404 });
  }
  const label = userLabel(ticket.status);
  return Response.json(
    {
      label: label.label,
      labelKey: label.key,
      step: progressStep(ticket.status),
      updatedAt: ticket.updated_at,
      ...(canSeeAllTickets(staff) ? { status: ticket.status } : {}),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
