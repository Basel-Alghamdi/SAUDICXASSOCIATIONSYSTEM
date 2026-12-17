import { describe, expect, it } from "vitest";
import { TICKET_STATUSES } from "./state";
import { progressStep, statusesForLabel, userLabel } from "./labels";

describe("user-facing labels", () => {
  it("maps every internal status to exactly one of 5 labels", () => {
    const labels = new Set(TICKET_STATUSES.map((s) => userLabel(s).label));
    expect(labels).toEqual(
      new Set(["بانتظار الاعتماد", "جاري التنفيذ", "تم الانتهاء", "لم يُعتمد", "نعمل على حلّ مشكلة في التنفيذ"]),
    );
  });

  it.each([
    ["submitted", "بانتظار الاعتماد"],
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
    ["failed", "نعمل على حلّ مشكلة في التنفيذ"],
    ["rolling_back", "نعمل على حلّ مشكلة في التنفيذ"],
    ["rolled_back", "نعمل على حلّ مشكلة في التنفيذ"],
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
