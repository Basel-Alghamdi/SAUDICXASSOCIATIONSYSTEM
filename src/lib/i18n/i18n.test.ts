import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { EN } from "./en";
import { dirOf, intlLocale, isLocale, makeT, translate } from "./index";
import { suggestionsFor } from "@/features/voice/chat";

const ARABIC = /[\u0600-\u06FF]/;
const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

/** Every `t("…")` string literal in the source code. */
function tCalls(): { file: string; text: string }[] {
  const src = fileURLToPath(new URL("../../", import.meta.url));
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (p === join(src, "lib/i18n")) continue; // the docs and tests here quote example strings
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)) files.push(p);
    }
  };
  walk(src);
  const re = /(?<![\w.$])t\(\s*(["'])((?:(?!\1)[^\\]|\\.)*)\1/g;
  return files.flatMap((file) =>
    [...readFileSync(file, "utf8").matchAll(re)].map((m) => ({ file: file.slice(src.length), text: JSON.parse(`"${m[2].replace(/\\'/g, "'").replace(/(?<!\\)"/g, '\\"')}"`) as string })),
  );
}

describe("translate", () => {
  it("returns Arabic as-is and English from the dictionary", () => {
    expect(translate("ar", "لوحة البيانات")).toBe("لوحة البيانات");
    expect(translate("en", "لوحة البيانات")).toBe("Dashboard");
  });
  it("falls back to Arabic when a string has no English yet", () => {
    expect(translate("en", "نص غير مترجم")).toBe("نص غير مترجم");
  });
  it("fills {variables} in both languages", () => {
    expect(translate("ar", "{n} عضو", { n: 3 })).toBe("3 عضو");
    expect(makeT("en")("{n} عضو", { n: 3 })).toBe("3 عضو");
  });
  it("uses a |context key for a word with two English meanings, showing plain Arabic", () => {
    expect(translate("ar", "العنوان|subject")).toBe("العنوان");
    expect(translate("en", "العنوان|subject")).toBe("Subject");
    expect(translate("en", "العنوان")).toBe("Title");
  });
  it("knows direction and number/date formats per language", () => {
    expect(dirOf("ar")).toBe("rtl");
    expect(dirOf("en")).toBe("ltr");
    expect(intlLocale("en")).toBe("en-GB");
    expect(isLocale("en") && isLocale("ar") && !isLocale("fr")).toBe(true);
  });
});

describe("English dictionary", () => {
  it.each(Object.entries(EN))("«%s» is Arabic → English with the same {variables}", (ar, en) => {
    expect(ar).toMatch(ARABIC);
    expect(en.trim()).not.toBe("");
    expect(en).not.toMatch(ARABIC);
    expect(placeholders(en)).toEqual(placeholders(ar));
  });

  it("translates every suggested question on the «مدار» home chat", () => {
    const roles = ["admin", "tech_reviewer", "finance", "staff_volunteer", "board"] as const;
    const missing = roles.flatMap((r) => suggestionsFor(r)).filter((s) => !(s in EN));
    expect(missing).toEqual([]);
  });

  it("has an English entry for every t(\"…\") in the code", () => {
    const missing = tCalls()
      .filter((c) => ARABIC.test(c.text) && !(c.text in EN))
      .map((c) => `${c.file}: ${c.text}`);
    expect(missing).toEqual([]);
  });
});
