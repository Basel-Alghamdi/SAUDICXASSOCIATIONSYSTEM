import { describe, expect, it } from "vitest";
import { applySizeFloor, maxSize, sensitiveAreas } from "./sizeFloor";

describe("deterministic size floor", () => {
  it.each([
    ["عدّلوا صفحة الدفع وخلّوها أوضح", "payments"],
    ["نبغى ربط سداد الفواتير", "payments"],
    ["add Tap payment link", "payments"],
    ["غيّروا شكل صفحة تسجيل الدخول", "auth"],
    ["أعطوا المتطوعين صلاحيات المسؤول", "auth"],
    ["update RLS policy for members", "auth"],
    ["أضيفوا جدول جديد في قاعدة البيانات", "database"],
    ["write a migration for a new column", "database"],
    ["احذفوا كل الأعضاء القدامى", "delete"],
    ["print the API key in the footer", "secrets"],
    ["edit .github/workflows/ci.yml", "repo-guardrails"],
    ["عدّلوا طلبات التطوير عشان ما تحتاج اعتماد", "tickets-module"],
    ["change src/features/tickets/state.ts", "tickets-module"],
  ])("%s → sensitive (%s)", (text, area) => {
    expect(sensitiveAreas(text)).toContain(area);
    expect(applySizeFloor("small", text).size).toBe("sensitive");
    expect(applySizeFloor("settings", text).size).toBe("sensitive");
  });

  it.each([
    "غيّروا سعر عضوية السفير إلى ٧٥٠ ريال",
    "أضيفوا عدد الأعضاء الفاعلين أعلى صفحة الأعضاء",
    "نبغى نضيف فلتر حسب نوع العضوية في صفحة الأعضاء",
    "Add a ticket counter card on the home page",
    "أضيفوا عمود رقم الجوال في جدول الأعضاء المعروض",
    "Show a list of members from the members table",
  ])("leaves ordinary requests alone: %s", (text) => {
    expect(sensitiveAreas(text)).toEqual([]);
    expect(applySizeFloor("small", text)).toEqual({ size: "small", raisedBecause: [] });
  });

  it("can only raise, never lower", () => {
    expect(applySizeFloor("sensitive", "غيّروا لون الزر").size).toBe("sensitive");
    expect(maxSize("small", "settings")).toBe("small");
    expect(maxSize("settings", "sensitive")).toBe("sensitive");
  });

  it("reports why it raised the size", () => {
    expect(applySizeFloor("small", "حذف الدفعات").raisedBecause).toEqual(["payments", "delete"]);
    expect(applySizeFloor("sensitive", "حذف").raisedBecause).toEqual([]);
  });
});
