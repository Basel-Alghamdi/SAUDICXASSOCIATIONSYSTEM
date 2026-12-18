import { describe, expect, it } from "vitest";
import { EN } from "@/lib/i18n/en";
import {
  CARD_DESIGNS,
  CARD_DESIGN_NAMES,
  CARD_MESSAGES,
  HONORIFICS,
  SIZE,
  caption,
  cardLayout,
  displayName,
  initials,
  membershipPhrase,
  shareLinks,
  type CardInput,
} from "./card";

const base: CardInput = { design: "official", message: "welcome", name: "عيد الأغا", plan: "سفير", honorific: "الأستاذ", organization: false };
const lines = (c: CardInput) => cardLayout(c).els.flatMap((e) => (e.k === "text" ? [e.runs.map((r) => r.text).join(" ")] : []));

describe("membership wording", () => {
  it("matches the association's posts: «عضوية السفير», and «العضوية الذهبية» for feminine plan names", () => {
    expect(membershipPhrase("سفير")).toBe("عضوية السفير");
    expect(membershipPhrase("منتسب")).toBe("عضوية المنتسب");
    expect(membershipPhrase("داعم")).toBe("عضوية الداعم");
    expect(membershipPhrase("ذهبية")).toBe("العضوية الذهبية");
    expect(membershipPhrase("ماسية")).toBe("العضوية الماسية");
    expect(membershipPhrase("عضوية السفير")).toBe("عضوية السفير");
    expect(membershipPhrase(" ")).toBe("عضوية الجمعية");
  });
  it("puts the honorific before the name, never for organizations", () => {
    expect(displayName(base)).toBe("الأستاذ / عيد الأغا");
    expect(displayName({ ...base, honorific: "" })).toBe("عيد الأغا");
    expect(displayName({ ...base, organization: true, name: "شركة النخبة" })).toBe("شركة النخبة");
  });
  it("uses the first and last word for the photo placeholder, skipping «ال», like the «N/A» posts", () => {
    expect(initials("نجلاء العبداللطيف")).toBe("ن/ع");
    expect(initials("عيد الأغا")).toBe("ع/أ");
    expect(initials("معين")).toBe("م");
    expect(initials("najla abdullatif")).toBe("N/A");
    expect(initials("  ")).toBe("؟");
  });
  it("gives an organization one letter, skipping words like «شركة»", () => {
    expect(initials("شركة النخبة للتقنية", true)).toBe("ن");
    expect(initials("Acme Group", true)).toBe("A");
    expect(initials("شركة", true)).toBe("ش");
  });
});

describe("card layouts", () => {
  it.each(CARD_DESIGNS.flatMap((d) => CARD_MESSAGES.map((m) => [d, m] as const)))("«%s» / %s shows the headline, name, logo, photo and handles", (design, message) => {
    const c = { ...base, design, message };
    const { els } = cardLayout(c);
    const text = lines(c).join(" | ");
    expect(text).toContain("عضوية السفير");
    expect(text).toContain(message === "welcome" ? "نرحب بعضو الجمعية في" : "يسعدني انضمامي للجمعية في");
    expect(text).toContain("الأستاذ / عيد الأغا");
    expect(text).toContain("cxa.sa");
    expect(text).toContain("@CXSaudi");
    expect(text).toContain("#تجربة_العميل");
    expect(els.filter((e) => e.k === "logo")).toHaveLength(1);
    expect(els.filter((e) => e.k === "photo")).toHaveLength(1);
  });

  it.each(CARD_DESIGNS)("«%s» keeps the logo, photo and text anchors on the 1080×1080 card", (design) => {
    for (const e of cardLayout({ ...base, design }).els) {
      if (e.k === "logo") expect(e.x >= 0 && e.x + e.w <= SIZE && e.y >= 0).toBe(true);
      if (e.k === "photo") expect(e.x - e.r >= 0 && e.x + e.r <= SIZE && e.y - e.r >= 0 && e.y + e.r <= SIZE).toBe(true);
      if (e.k === "text") {
        expect(e.y).toBeGreaterThan(0);
        expect(e.y).toBeLessThanOrEqual(SIZE);
        expect(e.x).toBeGreaterThanOrEqual(0);
        expect(e.x).toBeLessThanOrEqual(SIZE);
      }
    }
  });

  it("speaks for an organization in the plural", () => {
    const org = { ...base, organization: true, name: "شركة النخبة", plan: "ذهبية", message: "proud" as const };
    expect(lines(org).join(" ")).toContain("يسعدنا انضمامنا للجمعية في العضوية الذهبية");
    expect(lines({ ...org, message: "welcome" }).join(" ")).toContain("نرحب بشريكنا في");
  });

  it("makes the bold part of the headline the membership", () => {
    const head = cardLayout(base).els.find((e) => e.k === "text" && e.runs.length === 2);
    expect(head && head.k === "text" && head.runs[1]).toMatchObject({ text: "عضوية السفير", bold: true });
  });
});

describe("post text and sharing", () => {
  it("writes the post in the right voice, with the association's handle and site", () => {
    expect(caption(base)).toContain("نرحب بالأستاذ عيد الأغا في عضوية السفير");
    expect(caption({ ...base, honorific: "" })).toContain("نرحب بعضو الجمعية عيد الأغا في عضوية السفير");
    expect(caption({ ...base, organization: true, name: "شركة النخبة", plan: "ذهبية" })).toContain("نرحب بشريكنا «شركة النخبة» في العضوية الذهبية");
    expect(caption(base)).not.toMatch(/بـ/);
    const mine = caption({ ...base, message: "proud" });
    expect(mine).toContain("يسعدني انضمامي إلى جمعية تجربة العميل");
    for (const c of [caption(base), mine]) {
      // Latin handles on a line of their own (no Arabic before them), so «@CXSaudi» isn't flipped right-to-left.
      expect(c.split("\n")).toContain("@CXSaudi #CXSaudi");
      expect(c.split("\n")).toContain("#تجربة_العميل");
      expect(c).toContain("cxa.sa");
    }
  });
  it("opens each network's composer with the text filled in", () => {
    const l = shareLinks("أهلاً & مرحباً #CX");
    expect(l.linkedin).toBe(`https://www.linkedin.com/feed/?shareActive=true&text=${encodeURIComponent("أهلاً & مرحباً #CX")}`);
    expect(l.x.startsWith("https://x.com/intent/post?text=")).toBe(true);
    expect(l.whatsapp.startsWith("https://wa.me/?text=")).toBe(true);
    expect(l.linkedin).not.toContain("&text=أهلاً &");
  });
  it("has English for every design name and honorific the studio shows through t()", () => {
    for (const d of CARD_DESIGNS) expect(EN[CARD_DESIGN_NAMES[d]]).toBeTruthy();
    for (const h of HONORIFICS.filter(Boolean)) expect(EN[h]).toBeTruthy();
  });
});
