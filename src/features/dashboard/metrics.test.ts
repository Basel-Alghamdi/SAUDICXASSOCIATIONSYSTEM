import { describe, expect, it } from "vitest";
import { byMonth, expiringWithin, inRange, monthsOf, parseRange, pct, rangeInstants, renewalRate, riyadhDate, toCsv } from "./metrics";

describe("dashboard metrics", () => {
  it("defaults the range to this year and swaps inverted ranges", () => {
    expect(parseRange(undefined, undefined, "2026-12-18")).toEqual({ from: "2026-01-01", to: "2026-12-18" });
    expect(parseRange("2026-06-01", "2026-03-01", "2026-12-18")).toEqual({ from: "2026-03-01", to: "2026-06-01" });
    expect(parseRange("bad", "2026-13-45", "2026-12-18")).toEqual({ from: "2026-01-01", to: "2026-12-18" });
  });
  it("uses Riyadh dates", () => {
    expect(riyadhDate("2026-12-17T22:30:00Z")).toBe("2026-12-18");
    expect(rangeInstants({ from: "2026-12-01", to: "2026-12-31" })).toEqual({ start: "2026-11-30T21:00:00.000Z", end: "2026-12-31T21:00:00.000Z" });
    expect(inRange("2026-05-01", { from: "2026-01-01", to: "2026-12-31" })).toBe(true);
    expect(inRange(null, { from: "2026-01-01", to: "2026-12-31" })).toBe(false);
  });
  it("lists months across a year boundary", () => {
    expect(monthsOf({ from: "2025-11-20", to: "2026-02-03" })).toEqual(["2025-11", "2025-12", "2026-01", "2026-02"]);
  });
  it("sums by month", () => {
    const rows = [{ d: "2026-01-05", v: 700 }, { d: "2026-01-20", v: 300 }, { d: "2026-03-02", v: 50 }, { d: "2025-12-31", v: 9 }];
    expect(byMonth(rows, (r) => r.d, (r) => r.v, ["2026-01", "2026-02", "2026-03"])).toEqual([1000, 0, 50]);
  });
  it("rates", () => {
    expect(pct(1, 0)).toBeNull();
    expect(pct(31, 40)).toBe(78);
    expect(renewalRate(60, 24)).toBe(71);
    expect(renewalRate(0, 0)).toBeNull();
  });
  it("counts expiring memberships", () => {
    expect(expiringWithin(["2026-12-20", "2027-01-17", "2027-02-20", "2026-12-01", null], "2026-12-18", 30)).toBe(2);
    expect(expiringWithin(["2026-12-20", "2027-01-17", "2027-02-20"], "2026-12-18", 60)).toBe(2);
  });
  it("writes Excel-friendly CSV", () => {
    expect(toCsv([["المؤشر", "القيمة"], ['قال "مرحبا"', 5], ["a,b", null]])).toBe('\uFEFFالمؤشر,القيمة\r\n"قال ""مرحبا""",5\r\n"a,b",\r\n');
  });
});
