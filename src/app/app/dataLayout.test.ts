import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Data pages fill the screen: a wide fluid container, responsive card grids, and scrollable tables.
const src = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

describe("data pages use the available width", () => {
  it("the app container is fluid with a reasonable max width on very wide screens", () => {
    const layout = src("./layout.tsx");
    expect(layout).toContain("max-w-[1920px]");
    expect(layout).not.toContain("max-w-[1400px]");
    expect(layout).not.toContain("lg:px-10");
  });

  it.each(["./members/page.tsx", "./applications/page.tsx", "./events/page.tsx"])("%s lists cards in a responsive grid", (path) => {
    const page = src(path);
    expect(page).toMatch(/<ul className="grid grid-cols-1 gap-\d md:grid-cols-2 2xl:grid-cols-3">/);
  });

  it("monitoring rows sit two per row on wide screens", () => {
    expect(src("./monitoring/page.tsx")).toContain('<ul className="grid grid-cols-1 items-start gap-3 xl:grid-cols-2">');
  });

  it.each(["./events/page.tsx", "./monitoring/page.tsx"])("%s stat cards don't squeeze three across on small phones", (path) => {
    expect(src(path)).toMatch(/grid grid-cols-2 gap-3 sm:grid-cols-3/);
  });

  it("the dashboard table scrolls inside its card instead of overflowing the page", () => {
    const page = src("./dashboard/page.tsx");
    expect(page).toContain('<div className="mt-3 overflow-x-auto">');
    expect(page).toContain("min-w-[32rem]");
  });
});
