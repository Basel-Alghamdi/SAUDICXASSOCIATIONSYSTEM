import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Design v2: content sits in a centred column (~1120px) and lists of the same shape are tables that scroll
// sideways inside their card on small screens, instead of overflowing the page.
const src = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

describe("data pages (design v2)", () => {
  it("the app content is a centred column with the design's max width", () => {
    const layout = src("./layout.tsx");
    expect(layout).toContain("max-w-[1184px]"); // 1120px content + the page padding
    expect(layout).toContain("mx-auto");
  });

  it.each(["./members/page.tsx", "./applications/page.tsx", "./events/page.tsx", "./dashboard/page.tsx", "./monitoring/RiskBoard.tsx"])(
    "%s shows its list as a table",
    (path) => {
      expect(src(path)).toContain("ds-table");
    },
  );

  it.each(["./members/page.tsx", "./applications/page.tsx", "./events/page.tsx", "./dashboard/page.tsx"])("%s table scrolls inside its card", (path) => {
    expect(src(path)).toMatch(/ds-table-wrap|overflow-x-auto/);
  });

  it("tables scroll sideways inside their wrapper", () => {
    expect(src("../ds2.css")).toMatch(/\.ds-table-wrap \{ overflow-x: auto;/);
  });
});
