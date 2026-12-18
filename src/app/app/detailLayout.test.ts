import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Detail pages use the screen width: a two-column card grid on wide screens instead of a narrow centred column.
const src = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

describe("detail pages fill the screen", () => {
  it.each(["./members/[id]/page.tsx", "./applications/[id]/page.tsx", "./tickets/[id]/page.tsx"])("%s uses the detail grid", (path) => {
    const page = src(path);
    expect(page).toContain('className="detail-grid"');
    expect(page).not.toMatch(/mx-auto max-w-(xl|2xl|3xl) space-y-4/);
  });
  it("the detail grid has two columns on wide screens", () => {
    const css = src("../globals.css");
    expect(css).toMatch(/\.detail-grid \{\s*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/);
  });
});
