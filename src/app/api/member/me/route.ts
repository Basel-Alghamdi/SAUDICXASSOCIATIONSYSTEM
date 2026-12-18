import { cookies } from "next/headers";
import { SESSION_COOKIE, readSession } from "@/features/member-madar/otp";
import { memberSecret, myMembershipText } from "@/features/member-madar/service";

export const dynamic = "force-dynamic";

/** The verified member's own record (membership, renewal, registrations). 401 until the email is verified. */
export async function GET() {
  const email = readSession(memberSecret(), (await cookies()).get(SESSION_COOKIE)?.value);
  if (!email) return Response.json({ error: "not_verified" }, { status: 401 });
  try {
    return Response.json({ text: await myMembershipText(email) }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    console.error("[member me]", e);
    return Response.json({ error: "تعذّر جلب بيانات العضوية الآن." }, { status: 500 });
  }
}
