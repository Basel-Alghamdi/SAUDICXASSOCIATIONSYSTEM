import "server-only";
import { env } from "@/lib/env";
import { adminDb } from "@/lib/supabase/admin";

const SENDER_URL = "https://api.sender.net/v2/message/send";

export type EmailRecipient = { email: string; name?: string };

export type SendEmailInput = {
  to: EmailRecipient;
  subject: string;
  html: string; // already wrapped by renderEmail()
  text: string;
  templateKey?: string;
};

export type SendEmailResult = { status: "sent" | "failed" | "mocked"; providerId?: string; error?: string };

/** Sends through Sender.net, or logs a mocked send when SENDER_* is missing. Always writes email_log. Never throws. */
export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const apiKey = env.senderApiKey();
  const fromEmail = env.senderFromEmail();
  let result: SendEmailResult;

  if (!apiKey || !fromEmail) {
    result = { status: "mocked" };
    console.info(`[email:mock] to=${input.to.email} subject=${input.subject}`);
  } else {
    try {
      const res = await fetch(SENDER_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          from: { email: fromEmail, name: env.senderFromName() },
          to: { email: input.to.email, name: input.to.name ?? input.to.email },
          subject: input.subject,
          html: input.html,
          text: input.text,
        }),
        signal: AbortSignal.timeout(15_000),
      });
      const body = await res.text();
      if (!res.ok) {
        result = { status: "failed", error: `HTTP ${res.status}: ${body.slice(0, 500)}` };
      } else {
        let providerId: string | undefined;
        try {
          const json = JSON.parse(body);
          providerId = json?.data?.id ?? json?.id ?? json?.emailId ?? json?.message_id;
        } catch {
          /* non-JSON success body */
        }
        result = { status: "sent", providerId: providerId ? String(providerId) : undefined };
      }
    } catch (e) {
      result = { status: "failed", error: e instanceof Error ? e.message : String(e) };
    }
  }

  const { error } = await adminDb().from("email_log").insert({
    to_email: input.to.email,
    subject: input.subject,
    template_key: input.templateKey ?? null,
    status: result.status,
    provider_id: result.providerId ?? null,
    error: result.error ?? null,
  });
  if (error) console.error("[email] failed to write email_log", error.message);
  return result;
}

// ---------------------------------------------------------------------------
// Templates (stored in message_templates, editable by admins)
// ---------------------------------------------------------------------------

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Replaces {{name}} placeholders. Values are HTML-escaped and newlines become <br>. */
export function fillTemplate(template: string, vars: Record<string, string>, html = true): string {
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k: string) => {
    const v = vars[k] ?? "";
    return html ? escapeHtml(v).replace(/\n/g, "<br>") : v;
  });
}

export function htmlToText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h\d|li|tr)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Wraps body HTML in an RTL, mobile-friendly email layout with an optional big button. */
export function wrapEmailHtml(bodyHtml: string, button?: { label: string; url: string }): string {
  const btn = button
    ? `<p style="margin:28px 0 8px;text-align:center"><a href="${escapeHtml(button.url)}" style="display:inline-block;background:#0f766e;color:#ffffff;text-decoration:none;font-weight:700;font-size:18px;padding:14px 32px;border-radius:12px">${escapeHtml(button.label)}</a></p>`
    : "";
  return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f1f5f9">
<div dir="rtl" style="max-width:560px;margin:0 auto;padding:24px 16px;font-family:Tahoma,'Segoe UI',Arial,sans-serif;text-align:right;color:#0f172a;line-height:1.8;font-size:16px">
<div style="font-weight:800;font-size:20px;color:#0f766e;margin-bottom:16px">مدار · جمعية تجربة العميل</div>
<div style="background:#ffffff;border-radius:16px;padding:24px">${bodyHtml}${btn}</div>
<p style="color:#64748b;font-size:12px;margin-top:16px">هذه رسالة آلية من منصة مدار.</p>
</div></body></html>`;
}

export type RenderedEmail = { subject: string; html: string; text: string };

export async function renderEmail(
  templateKey: string,
  vars: Record<string, string>,
  button?: { label: string; url: string },
): Promise<RenderedEmail> {
  const { data, error } = await adminDb()
    .from("message_templates")
    .select("subject_ar, body_ar")
    .eq("key", templateKey)
    .maybeSingle();
  if (error || !data) throw new Error(`Email template not found: ${templateKey}`);
  const subject = fillTemplate(data.subject_ar, vars, false);
  const body = fillTemplate(data.body_ar, vars, true);
  const html = wrapEmailHtml(body, button);
  const text = htmlToText(body) + (button ? `\n\n${button.label}: ${button.url}` : "");
  return { subject, html, text };
}
