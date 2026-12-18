import { describe, expect, it } from "vitest";
import { CLOSABLE_STATUSES, TICKET_STATUSES, assertTransition, canTransition, formatTicketNumber, statusAfterApproval } from "./state";

describe("ticket state machine", () => {
  it("follows the happy code path", () => {
    const path = ["submitted", "awaiting_approval", "approved", "building", "pr_open", "merging", "deploying", "done"] as const;
    for (let i = 0; i < path.length - 1; i++) expect(canTransition(path[i], path[i + 1])).toBe(true);
  });

  it("follows the no-code settings path", () => {
    expect(canTransition("approved", "applying_settings")).toBe(true);
    expect(canTransition("applying_settings", "done")).toBe(true);
  });

  it("allows queueing and rollback", () => {
    expect(canTransition("approved", "queued")).toBe(true);
    expect(canTransition("queued", "building")).toBe(true);
    expect(canTransition("deploying", "rolling_back")).toBe(true);
    expect(canTransition("done", "rolling_back")).toBe(true);
    expect(canTransition("rolling_back", "rolled_back")).toBe(true);
  });

  it("rejects skipping approval and leaving terminal states", () => {
    expect(canTransition("submitted", "approved")).toBe(false);
    expect(canTransition("awaiting_approval", "building")).toBe(false);
    expect(canTransition("rejected", "approved")).toBe(false);
    expect(canTransition("rolled_back", "done")).toBe(false);
    expect(() => assertTransition("done", "building")).toThrow(/Invalid ticket transition/);
  });

  it("asks one question or declines only before approval", () => {
    expect(canTransition("submitted", "needs_clarification")).toBe(true);
    expect(canTransition("needs_clarification", "submitted")).toBe(true);
    expect(canTransition("submitted", "rejected")).toBe(true);
    expect(canTransition("building", "needs_clarification")).toBe(false);
    expect(canTransition("building", "rejected")).toBe(false);
  });

  it("re-plans after approval instead of failing", () => {
    expect(canTransition("building", "replanning")).toBe(true);
    expect(canTransition("pr_open", "replanning")).toBe(true);
    expect(canTransition("failed", "replanning")).toBe(true);
    expect(canTransition("replanning", "building")).toBe(true);
    expect(canTransition("replanning", "awaiting_approval")).toBe(true); // became sensitive
  });

  it("lets admins close stuck or unwanted tickets, never in-flight merges", () => {
    expect(CLOSABLE_STATUSES).toEqual(expect.arrayContaining(["failed", "needs_clarification", "awaiting_approval", "queued", "rolled_back"]));
    expect(CLOSABLE_STATUSES).not.toContain("merging");
    expect(CLOSABLE_STATUSES).not.toContain("deploying");
    expect(CLOSABLE_STATUSES).not.toContain("done");
  });

  it("every status has a transition table entry", () => {
    for (const s of TICKET_STATUSES) expect(() => canTransition(s, "done")).not.toThrow();
  });

  it("decides where approval leads", () => {
    expect(statusAfterApproval("settings", true, 0, 3)).toBe("applying_settings");
    expect(statusAfterApproval("settings", false, 0, 3)).toBe("building");
    expect(statusAfterApproval("small", false, 2, 3)).toBe("building");
    expect(statusAfterApproval("sensitive", false, 3, 3)).toBe("queued");
  });

  it("formats ticket numbers", () => {
    expect(formatTicketNumber(7)).toBe("T-0007");
    expect(formatTicketNumber(12345)).toBe("T-12345");
  });
});
