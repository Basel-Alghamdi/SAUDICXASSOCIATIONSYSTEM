import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { recordClick } from "@/features/campaigns/service";

/** Campaign call-to-action link: records that the recipient acted, then forwards to the destination. */
export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const dest = await recordClick((await ctx.params).token);
  return NextResponse.redirect(dest ?? `${env.appBaseUrl()}/`, 302);
}
