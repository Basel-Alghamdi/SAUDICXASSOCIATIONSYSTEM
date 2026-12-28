import { describe, expect, it } from "vitest";
import { parseNewPlan } from "./newPlan";

function form(fields: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}

const valid = {
  code: " gold-2027 ",
  name_ar: "العضوية الذهبية",
  name_en: "Gold",
  kind: "individual",
  price_sar: "٥٠٠",
  duration_months: "12",
  benefits: "حضور الفعاليات\n\n  خصم على الدورات  ",
  active: "on",
  requires_review: "on",
  sort: "7",
};

describe("parseNewPlan", () => {
  it("accepts a valid plan and normalizes it to table columns", () => {
    const r = parseNewPlan(form(valid));
    expect(r).toEqual({
      ok: true,
      data: {
        code: "GOLD-2027",
        name_ar: "العضوية الذهبية",
        name_en: "Gold",
        kind: "individual",
        price_sar: 500,
        duration_months: 12,
        benefits: ["حضور الفعاليات", "خصم على الدورات"],
        requires_review: true,
        requires_board_approval: false,
        active: true,
        sort: 7,
      },
    });
  });

  it("treats an empty price as «by agreement» and fills defaults", () => {
    const r = parseNewPlan(form({ code: "corp", name_ar: "المنشآت", kind: "organization" }));
    expect(r.ok && r.data).toMatchObject({ code: "CORP", name_en: "CORP", price_sar: null, duration_months: 12, sort: 0, active: false, benefits: [] });
  });

  it.each([
    [{ code: "" }, "رمز الخطة مطلوب"],
    [{ code: "ذهبية" }, "رمز الخطة بالأحرف الإنجليزية والأرقام فقط"],
    [{ name_ar: "  " }, "اسم الخطة مطلوب"],
    [{ kind: "" }, "نوع الخطة مطلوب"],
    [{ kind: "vip" }, "نوع الخطة مطلوب"],
    [{ price_sar: "-1" }, "السعر لا يمكن أن يكون سالبًا"],
    [{ price_sar: "abc" }, "السعر يجب أن يكون رقمًا"],
    [{ duration_months: "0" }, "المدة شهر واحد على الأقل"],
  ])("rejects %o with an Arabic message", (patch, message) => {
    expect(parseNewPlan(form({ ...valid, ...patch }))).toEqual({ ok: false, error: message });
  });
});
