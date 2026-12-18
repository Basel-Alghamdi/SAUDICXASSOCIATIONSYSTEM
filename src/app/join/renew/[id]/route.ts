import { NextResponse } from "next/server";
import { JourneyError, startRenewal } from "@/features/membership/service";

export const dynamic = "force-dynamic";

/** «جدّد عضويتك» link from the reminder email → payment page for the renewal. */
export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  try {
    const token = await startRenewal(id);
    return NextResponse.redirect(new URL(`/join/pay/${token}`, request.url));
  } catch (e) {
    const msg = e instanceof JourneyError ? e.userMessage : "تعذّر فتح صفحة التجديد.";
    if (!(e instanceof JourneyError)) console.error("[renew]", e);
    return new NextResponse(`<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><body style="font-family:sans-serif;padding:24px">${msg.replace(/</g, "&lt;")}</body></html>`, { status: 400, headers: { "content-type": "text/html; charset=utf-8" } });
  }
}
