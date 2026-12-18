import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Every design-system colour is a CSS variable with a dark and a light value, wired into Tailwind.
const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
const TOKENS = ["night-950", "night-900", "night-700", "snow", "mist", "indigo-500", "violet-300", "cyan-300", "mint-300", "cream-200", "coral-400", "ink", "white", "slate-200", "brand-50"];
const block = (selector: string) => {
  const start = css.indexOf(`${selector} {`);
  expect(start, selector).toBeGreaterThan(-1);
  return css.slice(start, css.indexOf("}", start));
};

describe("design system tokens", () => {
  it.each(TOKENS)("--color-%s reads its theme variable", (name) => {
    expect(css).toContain(`--color-${name}: var(--m-${name});`);
  });
  it.each(TOKENS)("--m-%s has a dark and a light value", (name) => {
    expect(block(":root, .theme-dark")).toMatch(new RegExp(`--m-${name}: #[0-9a-f]{6};`));
    expect(block(':root[data-theme="light"]')).toMatch(new RegExp(`--m-${name}: #[0-9a-f]{6};`));
  });
  it("cards are white in light mode and dark in dark mode", () => {
    expect(block(':root[data-theme="light"]')).toContain("--m-white: #ffffff;");
    expect(block(":root, .theme-dark")).not.toContain("--m-white: #ffffff;");
  });
  it("text on accent buttons and paper previews stay fixed in both themes", () => {
    expect(css).toContain("--color-on-accent: #ffffff;");
    expect(css).toContain("--color-paper: #ffffff;");
  });
  it("light mode follows the system unless the user chose dark", () => {
    expect(css).toContain('@media (prefers-color-scheme: light)');
    expect(css).toContain(':root:not([data-theme="dark"])');
  });
});
