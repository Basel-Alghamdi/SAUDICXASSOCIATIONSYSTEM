import { describe, expect, it } from "vitest";
import { WEIGHTS, levelOf, newlyHigh, scoreRisk, type RiskInput } from "./risk";

const healthy: RiskInput = {
  daysToExpiry: 200,
  eventsAttended12m: 3,
  registrations6m: 2,
  campaignClicks6m: 1,
  daysSinceActivity: 10,
  failedPayments: 0,
  remindersIgnored: 0,
  profileMissing: 0,
  profileFields: 4,
};

describe("leave-risk score", () => {
  it("weights sum to 100", () => {
    expect(Object.values(WEIGHTS).reduce((a, b) => a + b, 0)).toBe(100);
  });
  it("uses the landing-page thresholds", () => {
    expect(levelOf(70)).toBe("high");
    expect(levelOf(69)).toBe("medium");
    expect(levelOf(40)).toBe("medium");
    expect(levelOf(39)).toBe("low");
  });
  it("a healthy, engaged member is low with no action", () => {
    const r = scoreRisk(healthy);
    expect(r.score).toBe(0);
    expect(r.level).toBe("low");
    expect(r.step).toBe("none");
    expect(r.reasons).toEqual([]);
  });
  it("a disengaged member near expiry is high, with the top reasons first", () => {
    const r = scoreRisk({ ...healthy, daysToExpiry: 12, eventsAttended12m: 0, registrations6m: 0, campaignClicks6m: 0, daysSinceActivity: 220, remindersIgnored: 2 });
    expect(r.score).toBe(25 + 20 + 20 + 15 + 10);
    expect(r.level).toBe("high");
    expect(r.reasons[0]).toContain("تنتهي بعد 12 يوم");
    expect(r.reasons).toHaveLength(3);
    expect(r.step).toBe("renewal_call");
  });
  it("medium members without attendance get an event invitation", () => {
    const r = scoreRisk({ ...healthy, eventsAttended12m: 0, registrations6m: 0, campaignClicks6m: 0, daysSinceActivity: 100 });
    expect(r.score).toBe(20 + 15 + 12);
    expect(r.level).toBe("medium");
    expect(r.step).toBe("invite_event");
  });
  it("profile completeness counts proportionally, capped at its weight", () => {
    expect(scoreRisk({ ...healthy, profileMissing: 2, profileFields: 4 }).score).toBe(5);
    expect(scoreRisk({ ...healthy, profileMissing: 4, profileFields: 4 }).factors.find((f) => f.factor === "profile")!.points).toBe(10);
  });
  it("never exceeds 100", () => {
    const r = scoreRisk({ daysToExpiry: -40, eventsAttended12m: 0, registrations6m: 0, campaignClicks6m: 0, daysSinceActivity: null, failedPayments: 3, remindersIgnored: 5, profileMissing: 4, profileFields: 4 });
    expect(r.score).toBe(100);
  });
  it("finds members who just became high", () => {
    const prev = new Map([["a", "medium" as const], ["b", "high" as const]]);
    expect(newlyHigh(prev, [{ id: "a", level: "high" }, { id: "b", level: "high" }, { id: "c", level: "high" }, { id: "d", level: "low" }])).toEqual(["a", "c"]);
  });
});
