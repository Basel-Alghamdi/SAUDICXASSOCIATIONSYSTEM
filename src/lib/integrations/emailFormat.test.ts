import { describe, expect, it } from "vitest";
import { BREVO_URL, buildBrevoRequest, escapeHtml, fillTemplate, htmlToText, isDemoAddress, wrapEmailHtml } from "./emailFormat";

describe("Brevo request", () => {
  const req = buildBrevoRequest({
    apiKey: "test-key",
    from: { email: "noreply@madar.org", name: "مدار - جمعية تجربة العميل" },
    to: { email: "admin@madar.demo", name: "مسؤول" },
    subject: "طلب تطوير جديد يحتاج اعتماد — T-0007",
    html: "<p>مرحبا</p>",
    text: "مرحبا",
  });

  it("posts to the Brevo transactional endpoint with the right headers", () => {
    expect(req.url).toBe("https://api.brevo.com/v3/smtp/email");
    expect(BREVO_URL).toBe(req.url);
    expect(req.init.method).toBe("POST");
    expect(req.init.headers).toEqual({
      "api-key": "test-key",
      accept: "application/json",
      "content-type": "application/json",
    });
  });

  it("sends the Brevo body shape", () => {
    expect(JSON.parse(req.init.body)).toEqual({
      sender: { name: "مدار - جمعية تجربة العميل", email: "noreply@madar.org" },
      to: [{ email: "admin@madar.demo", name: "مسؤول" }],
      subject: "طلب تطوير جديد يحتاج اعتماد — T-0007",
      htmlContent: "<p>مرحبا</p>",
      textContent: "مرحبا",
    });
  });

  it("falls back to the email as the recipient name", () => {
    const r = buildBrevoRequest({ apiKey: "k", from: { email: "a@b.c", name: "n" }, to: { email: "x@y.z" }, subject: "s", html: "h", text: "t" });
    expect(JSON.parse(r.init.body).to).toEqual([{ email: "x@y.z", name: "x@y.z" }]);
  });

  it("adds attachments in Brevo's shape only when given", () => {
    const base = { apiKey: "k", from: { email: "a@b.c", name: "n" }, to: { email: "x@y.z" }, subject: "s", html: "h", text: "t" };
    expect(JSON.parse(buildBrevoRequest(base).init.body).attachment).toBeUndefined();
    const r = buildBrevoRequest({ ...base, attachments: [{ name: "invite.ics", contentBase64: "QkVHSU4=" }] });
    expect(JSON.parse(r.init.body).attachment).toEqual([{ name: "invite.ics", content: "QkVHSU4=" }]);
  });
});

describe("email templates", () => {
  it("fills placeholders and escapes user text", () => {
    const out = fillTemplate("<p>{{ name }}: {{text}}</p>", { name: "سارة", text: "<script>x</script>\nسطر" });
    expect(out).toBe("<p>سارة: &lt;script&gt;x&lt;/script&gt;<br>سطر</p>");
    expect(fillTemplate("تم إنهاء طلبك — {{n}}", { n: "T-0007" }, false)).toBe("تم إنهاء طلبك — T-0007");
    expect(escapeHtml(`"'&`)).toBe("&quot;&#39;&amp;");
  });

  it("wraps the body in an RTL layout with the big button", () => {
    const html = wrapEmailHtml("<p>نص</p>", { label: "افتح الطلب", url: "https://x.test/app/tickets/1?a=1&b=2" });
    expect(html).toContain('<html lang="ar" dir="rtl">');
    expect(html).toContain('dir="rtl"');
    expect(html).toContain("افتح الطلب");
    expect(html).toContain("https://x.test/app/tickets/1?a=1&amp;b=2");
  });

  it("shows the association logo at the top of the card when given", () => {
    const html = wrapEmailHtml("<p>نص</p>", undefined, "https://x.test/brand/cxa-logo-email.png?a=1&b=2");
    expect(html).toContain('<img src="https://x.test/brand/cxa-logo-email.png?a=1&amp;b=2"');
    // the official logo already spells the name: it is not typed next to it
    expect(html.match(/جمعية تجربة العميل/g)).toHaveLength(1);
    expect(html).toContain('alt="جمعية تجربة العميل"');
    expect(html.indexOf("<img")).toBeLessThan(html.indexOf("<p>نص</p>"));
    expect(html).not.toContain("مدار · جمعية تجربة العميل");
    // without a logo the text header stays
    expect(wrapEmailHtml("<p>نص</p>")).toContain("مدار · جمعية تجربة العميل");
  });

  it("produces a plain-text version", () => {
    expect(htmlToText("<p>سطر ١</p><p>A &amp; B<br>سطر ٢</p>")).toBe("سطر ١\nA & B\nسطر ٢");
  });
});

describe("demo address guard", () => {
  it("never sends to fake demo addresses", () => {
    expect(isDemoAddress("member12@example.com")).toBe(true);
    expect(isDemoAddress("admin@madar.demo")).toBe(true);
    expect(isDemoAddress("someone@gmail.com")).toBe(false);
  });
});
