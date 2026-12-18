import { describe, expect, it } from "vitest";
import { TICKET_STATUSES } from "./state";
import { progressStep, statusesForLabel, userLabel } from "./labels";

describe("user-facing labels", () => {
  it("maps every internal status to one of 5 labels — and none of them is a failure", () => {
    const labels = new Set(TICKET_STATUSES.map((s) => userLabel(s).label));
    expect(labels).toEqual(new Set(["نحتاج توضيح بسيط منك", "بانتظار الاعتماد", "جاري التنفيذ", "تم الانتهاء", "لم يُعتمد"]));
    for (const s of TICKET_STATUSES) expect(userLabel(s).label).not.toMatch(/مشكلة|فشل|خطأ/);
  });

  it.each([
    ["submitted", "بانتظار الاعتماد"],
    ["needs_clarification", "نحتاج توضيح بسيط منك"],
    ["replanning", "جاري التنفيذ"],
    ["closed", "لم يُعتمد"],
    ["awaiting_approval", "بانتظار الاعتماد"],
    ["approved", "جاري التنفيذ"],
    ["applying_settings", "جاري التنفيذ"],
    ["queued", "جاري التنفيذ"],
    ["building", "جاري التنفيذ"],
    ["pr_open", "جاري التنفيذ"],
    ["merging", "جاري التنفيذ"],
    ["deploying", "جاري التنفيذ"],
    ["done", "تم الانتهاء"],
    ["rejected", "لم يُعتمد"],
    ["failed", "جاري التنفيذ"],
    ["rolling_back", "جاري التنفيذ"],
    ["rolled_back", "جاري التنفيذ"],
  ] as const)("%s → %s", (status, label) => {
    expect(userLabel(status).label).toBe(label);
  });

  it("never leaks technical words into user labels", () => {
    for (const s of TICKET_STATUSES) {
      const { label, message } = userLabel(s);
      expect(`${label} ${message}`).not.toMatch(/github|pr\b|deploy|merge|ci\b|build/i);
    }
  });

  it("groups statuses per label for the admin tabs", () => {
    expect(statusesForLabel("pending")).toEqual(["submitted", "awaiting_approval"]);
    expect(statusesForLabel("done")).toEqual(["done"]);
  });

  it("computes the admin progress line", () => {
    expect(progressStep("awaiting_approval")).toBe(0);
    expect(progressStep("approved")).toBe(1);
    expect(progressStep("building")).toBe(2);
    expect(progressStep("done")).toBe(3);
  });
});
