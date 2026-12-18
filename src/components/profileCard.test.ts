import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { revealRadius } from "./ThemeToggle";
import { initial } from "./ProfileCard";

// The sign-out server action pulls in server-only code.
vi.mock("@/app/login/actions", () => ({ signOut: async () => {} }));

const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");

describe("theme switch reveal", () => {
  it("covers the farthest corner of the screen from the button", () => {
    // Button near the top-left: the farthest corner is bottom-right.
    expect(revealRadius(100, 50, 1000, 800)).toBeCloseTo(Math.hypot(900, 750));
    // Button near the bottom-right: the farthest corner is top-left.
    expect(revealRadius(950, 760, 1000, 800)).toBeCloseTo(Math.hypot(950, 760));
  });
  it("replaces the default cross-fade and holds colour fades while switching", () => {
    expect(css).toContain("html.madar-theme-switching::view-transition-new(root)");
    expect(css).toMatch(/html\.madar-theme-switching \*,[\s\S]*?transition: none !important;/);
  });
});

describe("profile card avatar", () => {
  it("uses the first letter of the name", () => {
    expect(initial("مسؤول الجمعية")).toBe("م");
    expect(initial("  سارة")).toBe("س");
    expect(initial("")).toBe("؟");
  });
});
