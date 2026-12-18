import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The Night design system tokens (from the Madar landing page design) must stay wired into Tailwind.
const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
const TOKENS: Record<string, string> = {
  "night-950": "#04050d",
  "night-900": "#0a0c1f",
  "night-700": "#1a1f45",
  snow: "#f5fbff",
  mist: "#b7c3e3",
  "indigo-500": "#5a3cf0",
  "violet-300": "#b9a0ff",
  "cyan-300": "#7deaff",
  "mint-300": "#8ef0cf",
  "cream-200": "#ffeab0",
  "coral-400": "#ff8a7a",
  ink: "#0b1030",
};

describe("design system tokens", () => {
  it.each(Object.entries(TOKENS))("--color-%s is %s", (name, value) => {
    expect(css).toContain(`--color-${name}: ${value};`);
  });
  it("cards (white) render as night-900", () => {
    expect(css).toContain("--color-white: #0a0c1f;");
  });
});
