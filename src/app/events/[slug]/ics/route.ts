import { buildIcs } from "@/features/events/model";
import { eventUrl, getEventBySlug } from "@/features/events/service";

export async function GET(_req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const ev = await getEventBySlug((await ctx.params).slug);
  if (!ev) return new Response("Not found", { status: 404 });
  return new Response(buildIcs({ ...ev, online_url: null }, eventUrl(ev)), {
    headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": `attachment; filename="madar-${ev.slug}.ics"` },
  });
}
