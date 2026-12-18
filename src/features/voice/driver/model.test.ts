import { describe, expect, it } from "vitest";
import { bestMatch, changesData, fold, hhmm, isoDate, matchScore, saidNo, saidYes, truthy, typingPlan, travelMs } from "./model";
import { pathOf } from "./tools";

describe("«مدار» on screen — matching what the agent says to what the page shows", () => {
  it("ignores diacritics, alef/yaa/taa forms, symbols and «(اختياري)»", () => {
    expect(fold("مين يقدر يسجّل؟")).toBe(fold("مين يقدر يسجل"));
    expect(fold("عن بُعد")).toBe("عن بعد");
    expect(fold("+ حملة جديدة")).toBe(fold("حملة جديدة"));
    expect(fold("نص الزر (اختياري)")).toBe(fold("نص الزر"));
    expect(fold("إنشاء الفعالية")).toBe(fold("انشاء الفعاليه"));
  });

  it("finds the field by its label, a prefix, or shared words", () => {
    expect(matchScore("العنوان", "العنوان")).toBe(1);
    expect(matchScore("حفظ", "حفظ ومراجعة قبل الإرسال")).toBeGreaterThanOrEqual(0.9);
    expect(matchScore("السعة", "السعة (عدد المقاعد)")).toBe(1);
    expect(matchScore("سارية", "سارية 12")).toBeGreaterThanOrEqual(0.9);
    expect(matchScore("ورشة قياس رضا العملاء", "فعاليةحضوريورشة قياس رضا العملاء")).toBeGreaterThanOrEqual(0.8);
    expect(matchScore("المدة", "نص الرسالة")).toBe(0);
  });

  it("picks the best field and refuses a guess when two fit equally", () => {
    const fields = ["العنوان", "نص الرسالة", "نص الزر (اختياري)", "رابط الزر"];
    expect(bestMatch("عنوان", fields, (f) => [f])).toBe("العنوان");
    expect(bestMatch("الرسالة", fields, (f) => [f])).toBe("نص الرسالة");
    expect(bestMatch("نص", fields, (f) => [f])).toBeNull(); // «نص الرسالة» or «نص الزر»?
    expect(bestMatch("المكان", fields, (f) => [f])).toBeNull();
  });
});

describe("which buttons need the user's yes", () => {
  it("save/send/approve buttons and every form submit do", () => {
    for (const t of ["Yes, roll back", "Roll back this change", "Decline", "Waitlist", "Deactivate", "Yes, schedule it", "انتظار", "ادعه لـ «ورشة»"]) expect(changesData(t, false), t).toBe(true);
    for (const t of ["حفظ ومراجعة قبل الإرسال", "إنشاء الفعالية", "نشر الإعلان", "أرسل الآن", "نعم، أرسل لـ 42", "موافقة", "تأكيد الاعتذار", "إصدار الشهادات", "سجّل حضور", "Save", "حذف"])
      expect(changesData(t, false), t).toBe(true);
    expect(changesData("أي شيء", true)).toBe(true);
  });
  it("links, tabs and views don't", () => {
    for (const t of ["+ حملة جديدة", "عرض المزيد", "القادمة (3)", "الإعدادات", "قالب الشهادة", "تذكرة", "الأعضاء", "رجوع", "الفعاليات"])
      expect(changesData(t, false), t).toBe(false);
  });
});

describe("values from speech", () => {
  it("reads yes/no", () => {
    expect(truthy("إيه")).toBe(true);
    expect(truthy("نعم")).toBe(true);
    expect(truthy("لا")).toBe(false);
    expect(truthy("يمكن")).toBeNull();
  });
  it("normalizes dates and times", () => {
    expect(isoDate("2026-12-25")).toBe("2026-12-25");
    expect(isoDate("25/12/2026")).toBe("2026-12-25");
    expect(isoDate("٢٠٢٦/١٢/٥")).toBe("2026-12-05");
    expect(isoDate("بكرة")).toBeNull();
    expect(hhmm("18:00")).toBe("18:00");
    expect(hhmm("7 مساءً")).toBe("19:00");
    expect(hhmm("٦:٣٠")).toBe("06:30");
    expect(hhmm("25:00")).toBeNull();
  });
});

describe("pacing and pages", () => {
  it("types a long text in a few seconds and a short one visibly", () => {
    const long = typingPlan(600);
    expect((600 / long.chunk) * long.delay).toBeLessThanOrEqual(2600);
    const short = typingPlan(6);
    expect(short.chunk).toBe(1);
    expect(short.delay).toBeGreaterThan(40);
    expect(travelMs(0)).toBeGreaterThanOrEqual(260);
    expect(travelMs(5000)).toBeLessThanOrEqual(900);
  });
  it("opens only pages inside the platform", () => {
    expect(pathOf("new_campaign")).toBe("/app/campaigns/new");
    expect(pathOf("/app/events/abc-123")).toBe("/app/events/abc-123");
    expect(pathOf("/app/members?status=active")).toBe("/app/members?status=active");
    expect(pathOf("https://evil.test")).toBeNull();
    expect(pathOf("/app/../login")).toBeNull();
    expect(pathOf("/login")).toBeNull();
  });
});

describe("the user's own yes", () => {
  it("counts a clear go-ahead, never one with a no in it", () => {
    for (const t of ["احفظ", "إيه احفظ", "تمام", "أرسلها", "نعم", "يلا", "ok"]) expect(saidYes(t), t).toBe(true);
    for (const t of ["لا ترسلها الحين", "لا", "انتظر شوي", "كم شخص بتوصله؟", "مو الحين", "العنوان: حفظ الملفات", "", "أرسل إيميل شخصي لنورة نطمئن عليها", "أي أعضاء بيوصلهم؟", "طيب ليش العدد قليل؟", "انشر إعلان إن التسجيل مفتوح للملتقى"]) expect(saidYes(t), t).toBe(false);
    for (const t of ["طيب احفظ", "إيه يا مدار أرسلها الحين"]) expect(saidYes(t), t).toBe(true);
  });
});

describe("a «no» stops a press", () => {
  it("spots no in any form", () => {
    for (const t of ["لا", "لا ترسلها", "انتظر", "وقف لحظة", "no"]) expect(saidNo(t), t).toBe(true);
    for (const t of ["إيه", "تمام احفظ", "أرسلها"]) expect(saidNo(t), t).toBe(false);
  });
});
