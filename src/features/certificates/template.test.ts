import { describe, expect, it } from "vitest";
import { DEFAULT_TEMPLATE, TemplateSchema, certificateLines, cpdHoursInYear, hoursLabel, isSavedTemplate, normalizeTemplate } from "./template";

describe("certificate template", () => {
  it("falls back to defaults for missing or blank keys", () => {
    expect(normalizeTemplate(null)).toEqual(DEFAULT_TEMPLATE);
    expect(normalizeTemplate({ title: "  ", signatory_name: "د. سارة" }).signatory_name).toBe("د. سارة");
    expect(normalizeTemplate({ title: "  " }).title).toBe(DEFAULT_TEMPLATE.title);
  });
  it("tells whether the edits match the saved template («محفوظ» badge)", () => {
    expect(isSavedTemplate(DEFAULT_TEMPLATE, DEFAULT_TEMPLATE)).toBe(true);
    expect(isSavedTemplate({ ...DEFAULT_TEMPLATE, title: ` ${DEFAULT_TEMPLATE.title} ` }, DEFAULT_TEMPLATE)).toBe(true);
    expect(isSavedTemplate({ ...DEFAULT_TEMPLATE, title: "شهادة مشاركة" }, DEFAULT_TEMPLATE)).toBe(false);
    expect(isSavedTemplate({ ...DEFAULT_TEMPLATE, design: "night" }, DEFAULT_TEMPLATE)).toBe(false);
  });
  it("validates admin edits", () => {
    expect(TemplateSchema.safeParse({ ...DEFAULT_TEMPLATE, title: "x" }).success).toBe(false);
    expect(TemplateSchema.safeParse(DEFAULT_TEMPLATE).success).toBe(true);
  });
  it("Arabic hour wording", () => {
    expect(hoursLabel(1)).toBe("ساعة واحدة");
    expect(hoursLabel(2)).toBe("ساعتان");
    expect(hoursLabel(6)).toBe("6 ساعات");
    expect(hoursLabel(12)).toBe("12 ساعة");
    expect(hoursLabel(1.5)).toBe("1.5 ساعة");
  });
  it("builds the printed lines", () => {
    const l = certificateLines(DEFAULT_TEMPLATE, { serial: "CX-CERT-2026-0001", verify_code: "AB", recipient_name: "نورة", program_title: "ورشة القياس", cpd_hours: 3, event_date: "2026-11-02", kind_label: "ورشة عمل" });
    expect(l.intro).toBe("تمنح جمعية تجربة العميل هذه الشهادة إلى");
    expect(l.attended).toBe("تقديراً لحضور ورشة عمل «ورشة القياس»");
    expect(l.details).toContain("3 ساعات");
    expect(l.details).toContain("2026");
  });
  it("sums CPD hours for one year only", () => {
    expect(cpdHoursInYear([{ cpd_hours: "3", event_date: "2026-02-01" }, { cpd_hours: 2.5, event_date: "2026-12-01" }, { cpd_hours: 4, event_date: "2025-12-30" }], 2026)).toBe(5.5);
  });
});
