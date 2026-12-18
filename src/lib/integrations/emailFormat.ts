// Pure email helpers (no I/O): Brevo request shape, templates, RTL wrapper. Unit-tested.

export const BREVO_URL = "https://api.brevo.com/v3/smtp/email";

export type EmailRecipient = { email: string; name?: string };

/** Builds the Brevo transactional email request (one recipient per send). */
export type EmailAttachment = { name: string; contentBase64: string };

export function buildBrevoRequest(input: {
  apiKey: string;
  from: { email: string; name: string };
  to: EmailRecipient;
  subject: string;
  html: string;
  text: string;
  /** Optional files (Brevo: base64 content + file name, e.g. invite.ics or certificate.pdf). */
  attachments?: EmailAttachment[];
}): { url: string; init: { method: "POST"; headers: Record<string, string>; body: string } } {
  return {
    url: BREVO_URL,
    init: {
      method: "POST",
      headers: {
        "api-key": input.apiKey,
        accept: "application/json",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        sender: { name: input.from.name, email: input.from.email },
        to: [{ email: input.to.email, name: input.to.name ?? input.to.email }],
        subject: input.subject,
        htmlContent: input.html,
        textContent: input.text,
        ...(input.attachments?.length
          ? { attachment: input.attachments.map((a) => ({ name: a.name, content: a.contentBase64 })) }
          : {}),
      }),
    },
  };
}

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

/** Wraps body HTML in an RTL, mobile-friendly email layout with an optional big button and the association logo. */
export function wrapEmailHtml(bodyHtml: string, button?: { label: string; url: string }, logoUrl?: string): string {
  // The association's official logo (brand pack, indigo on white) sits on white inside the card, so mail apps that
  // darken emails still show it. It already spells the name, so the name is not typed next to it (brand rule).
  const head = logoUrl
    ? `<img src="${escapeHtml(logoUrl)}" width="190" height="41" alt="جمعية تجربة العميل" style="display:block;border:0;width:190px;max-width:100%;height:auto;margin:0 0 20px">`
    : "";
  const btn = button
    ? `<p style="margin:28px 0 8px;text-align:center"><a href="${escapeHtml(button.url)}" style="display:inline-block;background:#3D3D96;color:#ffffff;text-decoration:none;font-weight:700;font-size:18px;padding:14px 32px;border-radius:999px">${escapeHtml(button.label)}</a></p>`
    : "";
  return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f1f5f9">
<div dir="rtl" style="max-width:560px;margin:0 auto;padding:24px 16px;font-family:Tahoma,'Segoe UI',Arial,sans-serif;text-align:right;color:#0f172a;line-height:1.8;font-size:16px">
${head ? "" : `<div style="font-weight:800;font-size:20px;color:#3D3D96;margin-bottom:16px">مدار · جمعية تجربة العميل</div>`}
<div style="background:#ffffff;border-radius:16px;padding:24px">${head}${bodyHtml}${btn}</div>
<p style="color:#64748b;font-size:12px;margin-top:16px">هذه رسالة آلية من منصة مدار.</p>
</div></body></html>`;
}

/** Addresses that must never receive real email (fake demo members, demo logins). */
export function isDemoAddress(email: string): boolean {
  return /@(example\.(com|org|net)|madar\.demo)$/i.test(email.trim());
}
