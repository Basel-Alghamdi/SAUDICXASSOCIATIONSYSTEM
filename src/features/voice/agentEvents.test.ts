import { describe, expect, it } from "vitest";
import { bestMatches, matchScore, normalizeTitle } from "./agentEvents";

describe("agent event matching", () => {
  it("normalises Arabic spelling variants", () => {
    expect(normalizeTitle("ورشة قياس رضا العملاء (CSAT)")).toBe("ورشه قياس رضا عملاء csat");
    expect(normalizeTitle("الملتقى الشتوي ٢٠٢٦")).toBe("ملتقي شتوي 2026");
  });
  it("matches what people actually say", () => {
    expect(matchScore("ورشة الرضا", "ورشة قياس رضا العملاء (CSAT وNPS)")).toBe(1);
    expect(matchScore("ملتقى الشتاء", "ملتقى تجربة العميل الشتوي 2026")).toBe(0.5);
  });
  it("returns the best, most recent matches", () => {
    const ev = [
      { title: "ورشة قياس رضا العملاء", starts_at: "2026-01-01T00:00:00Z" },
      { title: "رسم رحلة العميل من الصفر", starts_at: "2026-03-01T00:00:00Z" },
      { title: "ورشة قياس رضا العملاء", starts_at: "2026-06-01T00:00:00Z" },
    ];
    expect(bestMatches("ورشة رضا العملاء", ev).map((e) => e.starts_at)).toEqual(["2026-06-01T00:00:00Z", "2026-01-01T00:00:00Z"]);
    expect(bestMatches("شي ثاني تماماً", ev)).toEqual([]);
  });
});
