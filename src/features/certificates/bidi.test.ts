import { describe, expect, it } from "vitest";
import { visualRuns } from "./bidi";

describe("visualRuns", () => {
  it("keeps a pure Arabic line as one RTL run", () => {
    expect(visualRuns("شهادة حضور")).toEqual([{ text: "شهادة حضور", rtl: true }]);
  });
  it("puts trailing numbers on the left (visual order) and keeps their digit order", () => {
    expect(visualRuns("ساعات التطوير: 6")).toEqual([
      { text: "6", rtl: false },
      { text: "ساعات التطوير: ", rtl: true },
    ]);
  });
  it("keeps spaces inside an LTR run between two LTR words", () => {
    expect(visualRuns("ورشة CX Day 2026")).toEqual([
      { text: "CX Day 2026", rtl: false },
      { text: "ورشة ", rtl: true },
    ]);
  });
  it("handles a serial in the middle", () => {
    expect(visualRuns("رقم CX-CERT-2026-0001 صالح").map((r) => r.text)).toEqual([" صالح", "CX-CERT-2026-0001", "رقم "]);
  });
  it("mirrors brackets and guillemets inside RTL runs", () => {
    expect(visualRuns("ساعات (CPD).").map((r) => r.text)).toEqual([".(", "CPD", "ساعات )"]);
  });
});
