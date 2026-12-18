import { describe, expect, it } from "vitest";
import { LOGO_ASPECT, PAGE, certificateLayout, type El } from "./designs";
import { DEFAULT_TEMPLATE, DESIGNS, DESIGN_NAMES, TemplateSchema, normalizeTemplate, type CertificateData } from "./template";
import { EN } from "@/lib/i18n/en";

const D: CertificateData = { serial: "CX-CERT-2026-0001", verify_code: "AB", recipient_name: "نورة الشهري", program_title: "ورشة القياس", cpd_hours: 3, event_date: "2026-11-02", kind_label: "ورشة عمل" };
const texts = (els: El[]) => els.flatMap((e) => (e.k === "text" ? [e.text] : []));

describe("certificate designs", () => {
  it.each(DESIGNS)("«%s» prints every template field, the logo and the QR", (design) => {
    const tpl = { ...DEFAULT_TEMPLATE, design, logo_text: "شعار", signatory_name: "د. سارة", signatory_title: "الرئيسة" };
    const { els } = certificateLayout(tpl, D, "https://x.test/verify/AB");
    const all = texts(els).join(" | ");
    for (const s of [tpl.title, tpl.logo_text, tpl.signatory_name, tpl.signatory_title, D.recipient_name, D.serial, "x.test/verify/AB"]) expect(all).toContain(s);
    expect(all).toContain(tpl.association);
    expect(els.some((e) => e.k === "logo")).toBe(true);
    expect(els.filter((e) => e.k === "qr")).toHaveLength(1);
  });

  it.each(DESIGNS)("«%s» keeps text anchors on the page", (design) => {
    for (const e of certificateLayout({ ...DEFAULT_TEMPLATE, design }, D).els) {
      if (e.k !== "text") continue;
      expect(e.x).toBeGreaterThanOrEqual(0);
      expect(e.x).toBeLessThanOrEqual(PAGE.W);
      expect(e.y).toBeGreaterThan(0);
      expect(e.y).toBeLessThan(PAGE.H);
    }
  });

  it.each(DESIGNS)("«%s» prints the official logo whole, on the page and at least 30 mm wide, without retyping the name beside it", (design) => {
    const tpl = { ...DEFAULT_TEMPLATE, design, signatory_title: "الرئيسة" };
    const { els } = certificateLayout(tpl, D);
    const logo = els.find((e) => e.k === "logo");
    if (!logo || logo.k !== "logo") throw new Error("no logo");
    const w = LOGO_ASPECT * logo.h;
    expect(w).toBeGreaterThanOrEqual(85); // 30 mm in points (brand minimum for print)
    expect(logo.x).toBeGreaterThanOrEqual(0);
    expect(logo.x + w).toBeLessThanOrEqual(PAGE.W);
    expect(logo.y + logo.h).toBeLessThanOrEqual(PAGE.H);
    // The logo spells «جمعية تجربة العميل»: the name only appears inside the sentence, never as its own line.
    expect(texts(els)).not.toContain(tpl.association);
    // «مدار» on the logo's row (right-aligned, at most maxWidth wide) sits wholly before or after it.
    const label = els.find((e) => e.k === "text" && e.text === tpl.logo_text);
    if (label && label.k === "text" && label.align === "right" && Math.abs(label.y - logo.y) < logo.h)
      expect(label.x <= logo.x || label.x - (label.maxWidth ?? 0) >= logo.x + w).toBe(true);
  });

  it("dark designs use the white logo", () => {
    for (const design of ["night", "modern"] as const) {
      const logo = certificateLayout({ ...DEFAULT_TEMPLATE, design }, D).els.find((e) => e.k === "logo");
      expect(logo && logo.k === "logo" && logo.white).toBe(true);
    }
  });

  it("«classic» is the original certificate, point for point (issued certificates must not change)", () => {
    const { bg, els } = certificateLayout(DEFAULT_TEMPLATE, D, "https://x.test/verify/AB");
    expect(bg).toBe("#f5fbff");
    const at = (text: string) => els.find((e) => e.k === "text" && e.text === text);
    expect(at(DEFAULT_TEMPLATE.title)).toMatchObject({ x: 421, y: 420, size: 46, align: "center" });
    expect(at(D.recipient_name)).toMatchObject({ x: 421, y: 315, size: 38 });
    expect(at(DEFAULT_TEMPLATE.signatory_name)).toMatchObject({ x: 652, y: 104, size: 15 });
    expect(at(D.serial)).toMatchObject({ x: 160, y: 102 });
    expect(at("x.test/verify/AB")).toMatchObject({ x: 160, y: 84 });
    expect(els.find((e) => e.k === "qr")).toEqual({ k: "qr", x: 62, y: 60, size: 82 });
  });

  it("every design has an English name", () => {
    for (const d of DESIGNS) expect(EN[DESIGN_NAMES[d]]).toBeTruthy();
  });
});

describe("certificate template design", () => {
  it("certificates saved before designs existed stay «classic»", () => {
    expect(normalizeTemplate({ title: "شهادة" }).design).toBe("classic");
    expect(normalizeTemplate({ design: "neon" }).design).toBe("classic");
    expect(normalizeTemplate({ design: "night" }).design).toBe("night");
  });
  it("only accepts a known design", () => {
    expect(TemplateSchema.safeParse({ ...DEFAULT_TEMPLATE, design: "orbit" }).success).toBe(true);
    const bad = TemplateSchema.safeParse({ ...DEFAULT_TEMPLATE, design: "neon" });
    expect(bad.success).toBe(false);
    expect(bad.error?.issues[0]?.message).toBe("اختر تصميماً من القائمة.");
  });
});
