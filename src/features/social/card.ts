// Shareable member cards (1080×1080, the size LinkedIn/X/Instagram show best), like the association's
// «نرحب بعضو الجمعية في عضوية …» posts. A card is a plain list of shapes; ShareCardStudio draws it on a canvas
// in the browser (so a member's photo never leaves their device). Pure; unit-tested.

export const SIZE = 1080;
const CX = SIZE / 2;

export const CARD_DESIGNS = ["official", "light", "indigo", "spotlight"] as const;
export type CardDesign = (typeof CARD_DESIGNS)[number];
/** Arabic names (also the t() keys in the studio). */
export const CARD_DESIGN_NAMES: Record<CardDesign, string> = { official: "الرسمي", light: "فاتح", indigo: "نيلي", spotlight: "بارز" };

/** welcome: the association welcomes the member · proud: the member announces it themselves. */
export const CARD_MESSAGES = ["welcome", "proud"] as const;
export type CardMessage = (typeof CARD_MESSAGES)[number];

export const HONORIFICS = ["", "الأستاذ", "الأستاذة", "الدكتور", "الدكتورة", "المهندس", "المهندسة"] as const;
export type Honorific = (typeof HONORIFICS)[number];

export type CardInput = { design: CardDesign; message: CardMessage; name: string; plan: string; honorific: Honorific; organization: boolean };

export type Paint = string | { radial: { x: number; y: number; r: number; stops: [number, string][] } };
export type CardEl =
  | { k: "rect"; x: number; y: number; w: number; h: number; fill: string }
  | { k: "circle"; x: number; y: number; r: number; fill?: string; stroke?: string; sw?: number; o?: number }
  | { k: "line"; x1: number; y1: number; x2: number; y2: number; stroke: string; sw: number; o?: number }
  | { k: "text"; runs: { text: string; bold?: boolean; color?: string }[]; x: number; y: number; size: number; color: string; align: "center" | "left" | "right"; latin?: boolean; maxWidth?: number }
  | { k: "logo"; variant: "white" | "indigo"; x: number; y: number; w: number }
  /** The member's photo, cropped to a circle; without one, their initials on `fill`. */
  | { k: "photo"; x: number; y: number; r: number; fill: string; ink: string };
export type CardLayout = { bg: Paint; els: CardEl[] };

/** Official logo files (wide lockup: symbol + «جمعية تجربة العميل / SAUDI CX ASSOCIATION»). */
export const LOGO_SRC = { white: "/brand/cxa-logo-white.svg", indigo: "/brand/cxa-logo-indigo.svg" } as const;
/** Height ÷ width of the logo lockup (viewBox 2465 × 531). */
export const LOGO_RATIO = 531 / 2465;

const INDIGO = "#3D3D96";

/** «سفير» → «عضوية السفير», «ذهبية» → «العضوية الذهبية» (feminine plan names describe the membership). */
export function membershipPhrase(plan: string): string {
  const p = plan.trim().replace(/^عضوية\s+/, "");
  if (!p) return "عضوية الجمعية";
  const def = p.startsWith("ال") ? p : `ال${p}`;
  return p.endsWith("ة") ? `العضوية ${def}` : `عضوية ${def}`;
}

const ORG_WORDS = new Set(["شركة", "مؤسسة", "مجموعة", "مكتب", "مصنع", "جمعية", "منصة", "company", "co", "group"]);

/**
 * Letters for the photo placeholder, like the association's «N/A» posts: first/last word for a person
 * («ن/ع»: the slash keeps two Arabic letters from reading as a word), one letter for an organization
 * (its first word after «شركة», «مؤسسة»…). A leading «ال» is skipped.
 */
export function initials(name: string, organization = false): string {
  let words = name.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "؟";
  const letter = (w: string) => {
    const s = /^ال[\u0600-\u06FF]{2,}/.test(w) ? w.slice(2) : w;
    return Array.from(s)[0]?.toLocaleUpperCase("en") ?? "";
  };
  if (organization) {
    words = words.filter((w) => !ORG_WORDS.has(w.toLowerCase().replace(/\.$/, ""))).concat(words).slice(0, 1);
    return letter(words[0]);
  }
  return words.length === 1 ? letter(words[0]) : `${letter(words[0])}/${letter(words[words.length - 1])}`;
}

/** «الأستاذ / عيد الأغا», or just the name (organizations, or no honorific). */
export const displayName = (c: Pick<CardInput, "name" | "honorific" | "organization">) =>
  c.honorific && !c.organization ? `${c.honorific} / ${c.name.trim()}` : c.name.trim();

function headline(c: CardInput, regular: string, bold: string) {
  const lead = c.message === "welcome" ? (c.organization ? "نرحب بشريكنا في" : "نرحب بعضو الجمعية في") : c.organization ? "يسعدنا انضمامنا للجمعية في" : "يسعدني انضمامي للجمعية في";
  return [{ text: lead, color: regular }, { text: membershipPhrase(c.plan), bold: true, color: bold }];
}

const footer = (color: string): CardEl[] => [
  { k: "text", runs: [{ text: "#تجربة_العميل" }], x: 990, y: 1030, size: 24, color, align: "right" },
  { k: "text", runs: [{ text: "cxa.sa" }], x: CX, y: 1030, size: 24, color, align: "center", latin: true },
  { k: "text", runs: [{ text: "@CXSaudi" }], x: 90, y: 1030, size: 24, color, align: "left", latin: true },
];

const onCircle = (r: number, deg: number, cy: number) => ({ x: CX + r * Math.cos((deg * Math.PI) / 180), y: cy - r * Math.sin((deg * Math.PI) / 180) });

/** The association's own post look: deep purple glow, light arcs at the sides, the photo in an indigo ring. */
function official(c: CardInput): CardLayout {
  const white = "#f4f1ff";
  const side = (mirror: boolean): CardEl[] => {
    const x = (v: number) => (mirror ? SIZE - v : v);
    return [
      { k: "circle", x: x(-330), y: 560, r: 640, stroke: "#5b6cff", sw: 4, o: 0.55 },
      { k: "circle", x: x(-330), y: 560, r: 598, stroke: "#8a5cf6", sw: 2, o: 0.35 },
      { k: "circle", x: x(150), y: 480, r: 92, stroke: "#7d6df2", sw: 2, o: 0.4 },
      { k: "line", x1: x(60), y1: 70, x2: x(250), y2: 290, stroke: "#4b5bff", sw: 6, o: 0.5 },
      { k: "line", x1: x(18), y1: 330, x2: x(150), y2: 240, stroke: "#6b7cff", sw: 3, o: 0.35 },
    ];
  };
  return {
    bg: { radial: { x: CX, y: 560, r: 780, stops: [[0, "#3b1452"], [0.45, "#1c0b2c"], [1, "#06040c"]] } },
    els: [
      ...side(false),
      ...side(true),
      { k: "logo", variant: "white", x: CX - 160, y: 118, w: 320 },
      { k: "text", runs: headline(c, white, white), x: CX, y: 300, size: 46, color: white, align: "center", maxWidth: 940 },
      { k: "circle", x: CX, y: 590, r: 221, stroke: "#5b52d6", sw: 12 },
      { k: "photo", x: CX, y: 590, r: 215, fill: "#0a0712", ink: "#efe7df" },
      { k: "text", runs: [{ text: displayName(c) }], x: CX, y: 900, size: 52, color: white, align: "center", maxWidth: 940 },
      ...footer("#a8a3c4"),
    ],
  };
}

/** White paper, the indigo logo, and Madar's three orbit dots around the photo. */
function light(c: CardInput): CardLayout {
  const ink = "#1b1a4a";
  const cy = 590;
  return {
    bg: { radial: { x: CX, y: 540, r: 780, stops: [[0, "#ffffff"], [1, "#e9e8f8"]] } },
    els: [
      { k: "circle", x: CX, y: cy, r: 300, stroke: INDIGO, sw: 2, o: 0.14 },
      { k: "circle", x: CX, y: cy, r: 365, stroke: INDIGO, sw: 2, o: 0.09 },
      { k: "circle", x: CX, y: cy, r: 430, stroke: INDIGO, sw: 2, o: 0.05 },
      { k: "circle", ...onCircle(300, 35, cy), r: 9, fill: "#19b7d9" },
      { k: "circle", ...onCircle(365, 150, cy), r: 10, fill: "#8a7cf0" },
      { k: "circle", ...onCircle(300, 220, cy), r: 8, fill: "#3fbf88" },
      { k: "logo", variant: "indigo", x: CX - 160, y: 110, w: 320 },
      { k: "text", runs: headline(c, ink, INDIGO), x: CX, y: 300, size: 46, color: ink, align: "center", maxWidth: 940 },
      { k: "circle", x: CX, y: cy, r: 221, stroke: INDIGO, sw: 12 },
      { k: "photo", x: CX, y: cy, r: 215, fill: INDIGO, ink: "#ffffff" },
      { k: "text", runs: [{ text: displayName(c) }], x: CX, y: 900, size: 52, color: ink, align: "center", maxWidth: 940 },
      ...footer("#6b6b8a"),
    ],
  };
}

/** The brand indigo, with orbit rings spreading out from the photo. */
function indigo(c: CardInput): CardLayout {
  const white = "#ffffff";
  const cy = 590;
  return {
    bg: { radial: { x: CX, y: cy, r: 800, stops: [[0, "#5656bd"], [0.55, INDIGO], [1, "#23235e"]] } },
    els: [
      ...[270, 335, 400, 465].map((r, i): CardEl => ({ k: "circle", x: CX, y: cy, r, stroke: white, sw: 2, o: [0.2, 0.13, 0.08, 0.05][i] })),
      { k: "circle", ...onCircle(270, 30, cy), r: 7, fill: white, o: 0.85 },
      { k: "circle", ...onCircle(335, 145, cy), r: 8, fill: "#b9b8ff" },
      { k: "circle", ...onCircle(400, 205, cy), r: 6, fill: white, o: 0.6 },
      { k: "logo", variant: "white", x: CX - 160, y: 110, w: 320 },
      { k: "text", runs: headline(c, "#e4e3ff", white), x: CX, y: 300, size: 46, color: white, align: "center", maxWidth: 940 },
      { k: "circle", x: CX, y: cy, r: 221, stroke: white, sw: 12 },
      { k: "photo", x: CX, y: cy, r: 215, fill: "#23235e", ink: white },
      { k: "text", runs: [{ text: displayName(c) }], x: CX, y: 900, size: 52, color: white, align: "center", maxWidth: 940 },
      ...footer("#d6d5f5"),
    ],
  };
}

/** Near-black with the name on a solid indigo band. */
function spotlight(c: CardInput): CardLayout {
  const white = "#ffffff";
  const cy = 525;
  return {
    bg: { radial: { x: CX, y: 420, r: 700, stops: [[0, "#1d1d33"], [1, "#09090f"]] } },
    els: [
      { k: "rect", x: 0, y: 770, w: SIZE, h: SIZE - 770, fill: INDIGO },
      { k: "rect", x: 0, y: 764, w: SIZE, h: 6, fill: "#8a7cf0" },
      { k: "circle", x: 70, y: 70, r: 5, fill: "#19b7d9" },
      { k: "circle", x: 88, y: 70, r: 5, fill: "#8a7cf0" },
      { k: "circle", x: 106, y: 70, r: 5, fill: "#3fbf88" },
      { k: "logo", variant: "white", x: CX - 150, y: 96, w: 300 },
      { k: "text", runs: headline(c, "#c9c9dc", white), x: CX, y: 262, size: 44, color: white, align: "center", maxWidth: 940 },
      { k: "circle", x: CX, y: cy, r: 206, stroke: white, sw: 10 },
      { k: "photo", x: CX, y: cy, r: 200, fill: "#1d1d33", ink: white },
      { k: "text", runs: [{ text: displayName(c), bold: true }], x: CX, y: 885, size: 54, color: white, align: "center", maxWidth: 940 },
      ...footer("#d6d5f5"),
    ],
  };
}

const RENDER: Record<CardDesign, (c: CardInput) => CardLayout> = { official, light, indigo, spotlight };

export function cardLayout(c: CardInput): CardLayout {
  return RENDER[c.design](c);
}

/**
 * Ready-to-post text for the card (the member can edit it before posting). The Arabic hashtag and the Latin
 * handles get their own lines: networks set each line's direction from its first letter, so «@CXSaudi» stays whole.
 */
export function caption(c: CardInput): string {
  const phrase = membershipPhrase(c.plan);
  const name = c.name.trim();
  const tags = "\n\n#تجربة_العميل\n@CXSaudi #CXSaudi\ncxa.sa";
  if (c.message === "welcome") {
    // «بـ» + «الأستاذ» → «بالأستاذ»; never «بـعيد…» (it reads as «بعيد»).
    const who = c.organization ? `بشريكنا «${name}»` : c.honorific ? `ب${c.honorific} ${name}` : `بعضو الجمعية ${name}`;
    return `نرحب ${who} في ${phrase} بجمعية تجربة العميل 🎉\nنتطلع معاً لرفع مستوى تجربة العميل في المملكة.${tags}`;
  }
  return c.organization
    ? `يسعدنا انضمامنا إلى جمعية تجربة العميل في ${phrase} 🎉\nنتطلع للمساهمة مع مجتمع تجربة العميل في المملكة.${tags}`
    : `يسعدني انضمامي إلى جمعية تجربة العميل في ${phrase} 🎉\nأتطلع للتعلّم والمساهمة مع مجتمع تجربة العميل في المملكة.${tags}`;
}

/** Links that open each network's composer with the text filled in (the image is attached by the member). */
export function shareLinks(text: string) {
  const q = encodeURIComponent(text);
  return {
    linkedin: `https://www.linkedin.com/feed/?shareActive=true&text=${q}`,
    x: `https://x.com/intent/post?text=${q}`,
    whatsapp: `https://wa.me/?text=${q}`,
  };
}
