import { cookies } from "next/headers";
import { emailLogoUrl, sendEmail, wrapEmailHtml, htmlToText } from "@/lib/integrations/email";
import { SESSION_COOKIE, SESSION_TTL_MS, checkChallenge, cleanCode, isEmail, makeChallenge, makeSession, newCode, normalizeEmail } from "@/features/member-madar/otp";
import { allow, clientKey } from "@/features/member-madar/rateLimit";
import { memberByEmail, memberSecret } from "@/features/member-madar/service";

export const dynamic = "force-dynamic";

const SAME_ANSWER = "إذا كان هذا البريد مسجلاً في عضوية، وصله رمز تحقق من 6 أرقام صالح 10 دقائق.";

/**
 * Members' «مدار» identity check before anything personal.
 *  { action: "start", email }                 → emails a code; returns a signed challenge (same answer either way).
 *  { action: "confirm", code, challenge }     → sets the member session cookie (30 minutes).
 * Demo members (@example.com, which can't receive mail) see the code in the answer, labelled as demo.
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { action?: string; email?: string; code?: string; challenge?: string };
  const ip = clientKey(req);

  if (body.action === "start") {
    const email = normalizeEmail(String(body.email ?? ""));
    if (!isEmail(email)) return Response.json({ error: "البريد الإلكتروني غير صحيح." }, { status: 400 });
    if (!allow(`otp-ip:${ip}`, 8, 15 * 60_000) || !allow(`otp-mail:${email}`, 3, 15 * 60_000))
      return Response.json({ error: "طلبت رموزاً كثيرة. حاول بعد ربع ساعة." }, { status: 429 });
    const code = newCode();
    const challenge = makeChallenge(memberSecret(), email, code);
    const who = await memberByEmail(email);
    if (who.found && who.demo) {
      return Response.json({ challenge, message: SAME_ANSWER, demoCode: code, demoNote: "عضو تجريبي: بريده لا يستقبل رسائل، فهذا رمز التحقق التجريبي." });
    }
    if (who.found) {
      const html = wrapEmailHtml(
        `<p>أهلاً ${who.name ?? ""}،</p><p>رمز التحقق لمساعد «مدار» في جمعية تجربة العميل:</p><p style="font-size:28px;font-weight:700;letter-spacing:6px" dir="ltr">${code}</p><p>صالح لمدة 10 دقائق. إذا ما طلبته، تجاهل هذه الرسالة.</p>`,
        undefined,
        emailLogoUrl(),
      );
      const sent = await sendEmail({ to: { email, name: who.name ?? undefined }, subject: `رمز التحقق: ${code}`, html, text: htmlToText(html), templateKey: "member_otp" });
      if (sent.status === "failed") return Response.json({ error: "تعذّر إرسال الرمز الآن. حاول بعد قليل." }, { status: 502 });
    }
    return Response.json({ challenge, message: SAME_ANSWER });
  }

  if (body.action === "confirm") {
    if (!allow(`otp-try:${ip}`, 10, 15 * 60_000)) return Response.json({ error: "محاولات كثيرة. حاول بعد ربع ساعة." }, { status: 429 });
    const code = cleanCode(String(body.code ?? ""));
    const email = code ? checkChallenge(memberSecret(), String(body.challenge ?? ""), code) : null;
    if (!email) return Response.json({ error: "الرمز غير صحيح أو انتهت صلاحيته." }, { status: 400 });
    const who = await memberByEmail(email);
    if (!who.found) return Response.json({ error: "ما لقيت عضوية مرتبطة بهذا البريد." }, { status: 404 });
    (await cookies()).set(SESSION_COOKIE, makeSession(memberSecret(), email), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: SESSION_TTL_MS / 1000,
    });
    return Response.json({ ok: true, name: who.name });
  }

  return Response.json({ error: "طلب غير معروف." }, { status: 400 });
}

/** Ends the member session. */
export async function DELETE() {
  (await cookies()).delete(SESSION_COOKIE);
  return Response.json({ ok: true });
}
