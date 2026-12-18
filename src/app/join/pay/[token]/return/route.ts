import { NextResponse } from "next/server";
import { JourneyError, completeTapPayment } from "@/features/membership/service";

export const dynamic = "force-dynamic";

/** Tap redirects here after payment (?tap_id=chg_…). The charge is verified server-side. */
export async function GET(request: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const url = new URL(request.url);
  const chargeId = url.searchParams.get("tap_id") ?? "";
  try {
    await completeTapPayment(token, chargeId);
    return NextResponse.redirect(new URL(`/join/status/${token}?paid=1`, request.url));
  } catch (e) {
    const msg = e instanceof JourneyError ? e.userMessage : "تعذّر التحقق من الدفع، حاول مرة أخرى.";
    if (!(e instanceof JourneyError)) console.error("[tap return]", e);
    return NextResponse.redirect(new URL(`/join/pay/${token}?error=${encodeURIComponent(msg)}`, request.url));
  }
}
