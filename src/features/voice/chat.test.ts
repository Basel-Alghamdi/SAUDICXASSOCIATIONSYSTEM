import { describe, expect, it } from "vitest";
import { historyContext, richParts, speakable, suggestionsFor } from "./chat";

describe("«مدار» chat helpers", () => {
  it("gives no context for an empty chat", () => {
    expect(historyContext([])).toBe("");
  });
  it("labels who said what and keeps only the latest lines", () => {
    const lines = Array.from({ length: 20 }, (_, i) => ({ role: i % 2 ? ("agent" as const) : ("user" as const), text: `رسالة ${i}` }));
    const ctx = historyContext(lines, 4);
    expect(ctx).toContain("المستخدم: رسالة 16");
    expect(ctx).toContain("مدار: رسالة 19");
    expect(ctx).not.toContain("رسالة 15");
  });
  it("caps the context length", () => {
    expect(historyContext([{ role: "user", text: "أ".repeat(5000) }], 12, 100).length).toBeLessThan(200);
  });
  it("suggests admin tasks only to admins", () => {
    expect(suggestionsFor("admin")).toContain("وش الطلبات اللي تنتظر اعتمادي؟");
    expect(suggestionsFor("staff_volunteer")).not.toContain("وش الطلبات اللي تنتظر اعتمادي؟");
    expect(suggestionsFor("staff_volunteer")).not.toContain("مين الأعضاء المعرضين للمغادرة؟");
  });
});

describe("speakable", () => {
  it("drops markdown, bullets and links", () => {
    expect(speakable("**تم**\n- أول\n- ثاني https://x.y/z")).toBe("تم \nأول\nثاني");
  });
  it("cuts long answers at a sentence end", () => {
    const s = speakable("أ".repeat(60) + ". " + "ب".repeat(2000), 100);
    expect(s).toBe("أ".repeat(60) + ".");
  });
  it("is empty for empty text", () => {
    expect(speakable("  ")).toBe("");
  });
});

describe("richParts", () => {
  it("renders **bold** and bullets", () => {
    expect(richParts("- **إلى:** نورة")).toEqual([{ bold: false, text: "• " }, { bold: true, text: "إلى:" }, { bold: false, text: " نورة" }]);
  });
  it("leaves plain text alone", () => {
    expect(richParts("عندك 176 عضو")).toEqual([{ bold: false, text: "عندك 176 عضو" }]);
  });
});
