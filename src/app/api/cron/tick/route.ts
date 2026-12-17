import { env } from "@/lib/env";
import { runTick } from "@/features/tickets/worker";

export const dynamic = "force-dynamic";

/** Optional external trigger for the ticket worker (e.g. a Railway cron). Requires CRON_SECRET. */
export async function POST(request: Request) {
  const secret = env.cronSecret();
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ ok: false }, { status: 401 });
  }
  await runTick();
  return Response.json({ ok: true });
}
