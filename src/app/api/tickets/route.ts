import { after } from "next/server";
import { z } from "zod";
import { getCurrentStaff } from "@/lib/auth";
import { TicketError, submitTicket, triageTicket } from "@/features/tickets/service";
import { userLabel } from "@/features/tickets/labels";
import { formatTicketNumber } from "@/features/tickets/state";
import { pageNote, pageOf } from "@/lib/pageContext";

export const dynamic = "force-dynamic";

const Body = z.object({
  title: z.string().trim().max(200).optional(),
  description: z.string().trim().min(5).max(5000),
  channel: z.enum(["web", "voice"]).default("web"),
  page: z.string().max(300).optional(), // the page the user was on (path); added to the text so the plan targets it
});

/** Create a change request (used by the voice assistant). Same checks, limits and audit as the form. */
export async function POST(request: Request) {
  const staff = await getCurrentStaff();
  if (!staff) return Response.json({ error: "unauthorized" }, { status: 401 });
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "اكتب الطلب بشكل أوضح." }, { status: 400 });
  try {
    const description = parsed.data.description + pageNote(pageOf(parsed.data.page)?.route);
    const ticket = await submitTicket(staff, description, [], parsed.data.channel);
    after(() => triageTicket(ticket.id));
    return Response.json({ id: ticket.id, number: formatTicketNumber(ticket.number), label: userLabel(ticket.status).label }, { status: 201 });
  } catch (e) {
    if (e instanceof TicketError) return Response.json({ error: e.userMessage }, { status: 429 });
    console.error("[api/tickets]", e);
    return Response.json({ error: "تعذّر إرسال الطلب." }, { status: 500 });
  }
}
