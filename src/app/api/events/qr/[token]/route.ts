import QRCode from "qrcode";
import { checkinUrl, getRegistrationByToken } from "@/features/events/service";

/** PNG QR code for an attendee's check-in link (used in the acceptance email and the ticket page). */
export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const found = await getRegistrationByToken("checkin_token", token);
  if (!found) return new Response("Not found", { status: 404 });
  const png = await QRCode.toBuffer(checkinUrl(token), { type: "png", width: 480, margin: 1, errorCorrectionLevel: "M", color: { dark: "#0b1030", light: "#ffffff" } });
  return new Response(new Uint8Array(png), { headers: { "content-type": "image/png", "cache-control": "private, max-age=86400" } });
}
