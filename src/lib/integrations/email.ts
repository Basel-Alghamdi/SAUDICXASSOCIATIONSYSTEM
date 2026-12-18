import "server-only";
import { env } from "@/lib/env";
import { adminDb } from "@/lib/supabase/admin";
import { buildBrevoRequest, fillTemplate, htmlToText, isDemoAddress, wrapEmailHtml, type EmailAttachment, type EmailRecipient } from "./emailFormat";

export type { EmailAttachment, EmailRecipient } from "./emailFormat";
export { escapeHtml, fillTemplate, htmlToText, wrapEmailHtml } from "./emailFormat";

export type SendEmailInput = {
  to: EmailRecipient;
  subject: string;
  html: string; // already wrapped by renderEmail()
  text: string;
  templateKey?: string;
  attachments?: EmailAttachment[];
};

export type SendEmailResult = { status: "sent" | "failed" | "mocked"; providerId?: string; error?: string };

/** Sends through Brevo, or logs a mocked send when BREVO_* is missing. Always writes email_log. Never throws. */
export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const apiKey = env.brevoApiKey();
  const fromEmail = env.brevoFromEmail();
  let result: SendEmailResult;

  if (!apiKey || !fromEmail || isDemoAddress(input.to.email)) {
    result = { status: "mocked" };
    console.info(`[email:mock] to=${input.to.email} subject=${input.subject}`);
  } else {
    try {
      const { url, init } = buildBrevoRequest({
        apiKey,
        from: { email: fromEmail, name: env.brevoFromName() },
        to: input.to,
        subject: input.subject,
        html: input.html,
        text: input.text,
        attachments: input.attachments,
      });
      const res = await fetch(url, { ...init, signal: AbortSignal.timeout(15_000) });
      const body = await res.text();
      if (!res.ok) {
        result = { status: "failed", error: `HTTP ${res.status}: ${body.slice(0, 500)}` };
      } else {
        let providerId: string | undefined;
        try {
          providerId = (JSON.parse(body) as { messageId?: string }).messageId;
        } catch {
          /* non-JSON success body */
        }
        result = { status: "sent", providerId };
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

// Templates are stored in message_templates and editable by admins.
export type RenderedEmail = { subject: string; html: string; text: string };

/**
 * The logo in every email. Absolute, so mail apps can load it; local sends point at the live site, which serves the
 * same file. A new file name when the logo changes: mail apps (Gmail's image proxy) cache images by address.
 */
export const emailLogoUrl = () => `${env.productionUrl() ?? env.appBaseUrl()}/brand/cxa-logo-email.png`;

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
  const html = wrapEmailHtml(body, button, emailLogoUrl());
  const text = htmlToText(body) + (button ? `\n\n${button.label}: ${button.url}` : "");
  return { subject, html, text };
}
