// Certificate designs as plain shape lists on a landscape A4 page (842 × 595 pt, origin bottom-left, y up).
// pdf.ts draws them into the PDF and CertificatePreview.tsx draws the same list as HTML, so the live preview
// always matches the printed certificate. Pure; unit-tested.
import { certificateLines, isDesign, type CertificateData, type CertificateDesign, type CertificateTemplate } from "./template";

export { DESIGNS, DESIGN_NAMES, isDesign, type CertificateDesign } from "./template";

export const PAGE = { W: 842, H: 595 } as const;
/** Width / height of the CX logo files (cx-logo-hd.png and its white twin). */
export const LOGO_ASPECT = 632 / 376;

export type Font = "regular" | "bold" | "latin";
export type Align = "left" | "center" | "right";
export type El =
  | { k: "rect"; x: number; y: number; w: number; h: number; fill?: string; stroke?: string; sw?: number; o?: number }
  | { k: "circle"; x: number; y: number; r: number; fill?: string; stroke?: string; sw?: number; o?: number }
  | { k: "text"; text: string; x: number; y: number; size: number; font: Font; color: string; align?: Align; maxWidth?: number }
  | { k: "logo"; x: number; y: number; h: number; white?: boolean }
  | { k: "qr"; x: number; y: number; size: number };
export type Layout = { bg: string; els: El[] };

const C = {
  night: "#04050d",
  snow: "#f5fbff",
  indigo: "#5a3cf0",
  indigoDeep: "#2a1785",
  cyan: "#19b7d9",
  violet: "#b9a0ff",
  mint: "#3fbf88",
  ink: "#0b1030",
  slate: "#3b4468",
  mist: "#b8bdd0",
  gold: "#b08d3c",
  goldDeep: "#8a6a24",
  cream: "#fbf7ec",
  white: "#ffffff",
};

const { W, H } = PAGE;
const logoW = (h: number) => LOGO_ASPECT * h;
const SCAN = "امسح للتحقق من الشهادة";

/** A point on a circle (degrees, counter-clockwise from 3 o'clock). */
const onCircle = (cx: number, cy: number, r: number, deg: number) => ({ x: cx + r * Math.cos((deg * Math.PI) / 180), y: cy + r * Math.sin((deg * Math.PI) / 180) });

type Ctx = { t: CertificateTemplate; l: ReturnType<typeof certificateLines>; url: string | null };

/** The verification block: QR, «scan» line, serial and (in the PDF) the URL. */
function verification(c: Ctx, o: { x: number; y: number; size: number; textX: number; align: Align; ink: string; accent: string; muted: string; urlWidth: number }): El[] {
  const top = o.y + o.size - 20;
  return [
    { k: "qr", x: o.x, y: o.y, size: o.size },
    { k: "text", text: SCAN, x: o.textX, y: top, size: 11, font: "bold", color: o.ink, align: o.align },
    { k: "text", text: c.l.serial, x: o.textX, y: top - 20, size: 11, font: "latin", color: o.accent, align: o.align },
    ...(c.url ? [{ k: "text" as const, text: c.url.replace(/^https?:\/\//, ""), x: o.textX, y: top - 38, size: 7.5, font: "latin" as const, color: o.muted, align: o.align, maxWidth: o.urlWidth }] : []),
  ];
}

/** Signature line, name and title, centred on x. */
function signatory(c: Ctx, o: { x: number; y: number; line: string; ink: string; muted: string; align?: Align; lineW?: number }): El[] {
  const lw = o.lineW ?? 200;
  const align = o.align ?? "center";
  const lineX = align === "center" ? o.x - lw / 2 : align === "right" ? o.x - lw : o.x;
  return [
    { k: "rect", x: lineX, y: o.y, w: lw, h: 1, fill: o.line },
    { k: "text", text: c.t.signatory_name, x: o.x, y: o.y - 24, size: 15, font: "bold", color: o.ink, align, maxWidth: 220 },
    { k: "text", text: c.t.signatory_title, x: o.x, y: o.y - 44, size: 11, font: "regular", color: o.muted, align, maxWidth: 240 },
  ];
}

/** The original Madar certificate (unchanged): indigo top bar, violet frame. */
function classic(c: Ctx): Layout {
  const { t, l } = c;
  return {
    bg: C.snow,
    els: [
      { k: "rect", x: 0, y: H - 14, w: W, h: 14, fill: C.indigo },
      { k: "rect", x: 0, y: 0, w: W, h: 6, fill: C.cyan },
      { k: "rect", x: 24, y: 24, w: W - 48, h: H - 62, stroke: C.violet, sw: 1.2 },
      { k: "logo", x: W - 44 - logoW(46), y: H - 105, h: 46 },
      { k: "text", text: t.logo_text, x: W - 136, y: H - 80, size: 30, font: "bold", color: C.ink, align: "right", maxWidth: 220 },
      { k: "text", text: t.association, x: W - 136, y: H - 102, size: 12, font: "regular", color: C.slate, align: "right", maxWidth: 260 },
      { k: "text", text: "MADAR", x: 60, y: H - 78, size: 10, font: "latin", color: C.indigo },
      { k: "text", text: l.title, x: W / 2, y: H - 175, size: 46, font: "bold", color: C.indigoDeep, align: "center", maxWidth: W - 160 },
      { k: "text", text: l.intro, x: W / 2, y: H - 222, size: 17, font: "regular", color: C.slate, align: "center", maxWidth: W - 160 },
      { k: "text", text: l.name, x: W / 2, y: H - 280, size: 38, font: "bold", color: C.ink, align: "center", maxWidth: W - 180 },
      { k: "rect", x: W / 2 - 120, y: H - 298, w: 240, h: 2, fill: C.cyan },
      { k: "text", text: l.attended, x: W / 2, y: H - 340, size: 19, font: "bold", color: C.ink, align: "center", maxWidth: W - 160 },
      { k: "text", text: l.details, x: W / 2, y: H - 372, size: 15, font: "regular", color: C.slate, align: "center", maxWidth: W - 160 },
      ...signatory(c, { x: W - 190, y: 128, line: C.slate, ink: C.ink, muted: C.slate }),
      ...verification(c, { x: 62, y: 60, size: 82, textX: 160, align: "left", ink: C.ink, accent: C.indigo, muted: C.slate, urlWidth: 330 }),
    ],
  };
}

/** Night: the landing page's dark hero — a soft indigo glow and orbit rings with their three dots. */
function night(c: Ctx): Layout {
  const { t, l } = c;
  const cx = W / 2;
  const cy = H / 2 + 10;
  // Many faint discs stacked: a soft radial glow (PDF has no gradients here).
  const glow: El[] = Array.from({ length: 14 }, (_, i) => ({ k: "circle" as const, x: cx, y: H - 215, r: 310 - i * 15, fill: C.indigo, o: 0.03 }));
  const rings: El[] = [
    { k: "circle", x: cx, y: cy, r: 250, stroke: C.violet, sw: 0.8, o: 0.28 },
    { k: "circle", x: cx, y: cy, r: 330, stroke: C.cyan, sw: 0.8, o: 0.2 },
    { k: "circle", x: cx, y: cy, r: 410, stroke: C.violet, sw: 0.8, o: 0.14 },
  ];
  const dots: El[] = [
    { k: "circle", ...onCircle(cx, cy, 250, 32), r: 4, fill: C.cyan },
    { k: "circle", ...onCircle(cx, cy, 330, 152), r: 4.5, fill: C.violet },
    { k: "circle", ...onCircle(cx, cy, 250, 208), r: 3.5, fill: C.mint },
  ];
  return {
    bg: C.night,
    els: [
      ...glow,
      ...rings,
      ...dots,
      { k: "rect", x: 24, y: 24, w: W - 48, h: H - 48, stroke: C.violet, sw: 1, o: 0.35 },
      { k: "logo", x: W - 60 - logoW(40), y: H - 96, h: 40, white: true },
      { k: "text", text: t.logo_text, x: W - 76 - logoW(40), y: H - 70, size: 24, font: "bold", color: C.snow, align: "right", maxWidth: 200 },
      { k: "text", text: t.association, x: W - 76 - logoW(40), y: H - 89, size: 11, font: "regular", color: C.mist, align: "right", maxWidth: 240 },
      { k: "text", text: "MADAR", x: 60, y: H - 76, size: 10, font: "latin", color: C.violet },
      { k: "circle", x: 117, y: H - 72, r: 2.5, fill: C.cyan },
      { k: "circle", x: 126, y: H - 72, r: 2.5, fill: C.violet },
      { k: "circle", x: 135, y: H - 72, r: 2.5, fill: C.mint },
      { k: "text", text: l.title, x: cx, y: H - 190, size: 48, font: "bold", color: C.snow, align: "center", maxWidth: W - 160 },
      { k: "text", text: l.intro, x: cx, y: H - 232, size: 16, font: "regular", color: C.mist, align: "center", maxWidth: W - 160 },
      { k: "text", text: l.name, x: cx, y: H - 292, size: 40, font: "bold", color: C.snow, align: "center", maxWidth: W - 180 },
      { k: "rect", x: cx - 110, y: H - 310, w: 220, h: 2, fill: C.cyan },
      { k: "text", text: l.attended, x: cx, y: H - 350, size: 18, font: "bold", color: C.snow, align: "center", maxWidth: W - 160 },
      { k: "text", text: l.details, x: cx, y: H - 380, size: 14, font: "regular", color: C.mist, align: "center", maxWidth: W - 160 },
      ...signatory(c, { x: W - 190, y: 120, line: C.violet, ink: C.snow, muted: C.mist }),
      ...verification(c, { x: 62, y: 58, size: 80, textX: 158, align: "left", ink: C.snow, accent: C.cyan, muted: "#8f96ad", urlWidth: 330 }),
    ],
  };
}

/** Orbit: clean white paper with orbit arcs rising from the corner and the three coloured dots. */
function orbit(c: Ctx): Layout {
  const { t, l } = c;
  const cx = W / 2;
  const o = { x: -60, y: -80 };
  const tr = { x: W + 30, y: H + 30 };
  return {
    bg: C.white,
    els: [
      { k: "rect", x: 20, y: 20, w: W - 40, h: H - 40, stroke: "#e4e0fb", sw: 1 },
      { k: "circle", ...o, r: 260, stroke: C.violet, sw: 1.2, o: 0.55 },
      { k: "circle", ...o, r: 330, stroke: C.cyan, sw: 1, o: 0.45 },
      { k: "circle", ...o, r: 400, stroke: C.mint, sw: 1, o: 0.4 },
      { k: "circle", ...onCircle(o.x, o.y, 260, 52), r: 5, fill: C.violet },
      { k: "circle", ...onCircle(o.x, o.y, 330, 30), r: 4.5, fill: C.cyan },
      { k: "circle", ...onCircle(o.x, o.y, 400, 62), r: 4, fill: C.mint },
      { k: "circle", ...tr, r: 120, stroke: C.violet, sw: 1, o: 0.35 },
      { k: "circle", ...tr, r: 170, stroke: C.cyan, sw: 1, o: 0.25 },
      { k: "logo", x: W - 56 - logoW(44), y: H - 100, h: 44 },
      { k: "text", text: t.logo_text, x: W - 70 - logoW(44), y: H - 72, size: 26, font: "bold", color: C.ink, align: "right", maxWidth: 220 },
      { k: "text", text: t.association, x: W - 70 - logoW(44), y: H - 92, size: 11, font: "regular", color: C.slate, align: "right", maxWidth: 260 },
      { k: "circle", x: 64, y: H - 66, r: 4, fill: C.cyan },
      { k: "circle", x: 76, y: H - 66, r: 4, fill: C.violet },
      { k: "circle", x: 88, y: H - 66, r: 4, fill: C.mint },
      { k: "text", text: "MADAR", x: 60, y: H - 88, size: 9, font: "latin", color: C.indigo },
      { k: "text", text: l.title, x: cx, y: H - 185, size: 44, font: "bold", color: C.indigo, align: "center", maxWidth: W - 160 },
      { k: "text", text: l.intro, x: cx, y: H - 228, size: 16, font: "regular", color: C.slate, align: "center", maxWidth: W - 160 },
      { k: "text", text: l.name, x: cx, y: H - 288, size: 40, font: "bold", color: C.ink, align: "center", maxWidth: W - 180 },
      { k: "rect", x: cx - 90, y: H - 306, w: 60, h: 3, fill: C.cyan },
      { k: "rect", x: cx - 30, y: H - 306, w: 60, h: 3, fill: C.violet },
      { k: "rect", x: cx + 30, y: H - 306, w: 60, h: 3, fill: C.mint },
      { k: "text", text: l.attended, x: cx, y: H - 346, size: 18, font: "bold", color: C.ink, align: "center", maxWidth: W - 160 },
      { k: "text", text: l.details, x: cx, y: H - 376, size: 14, font: "regular", color: C.slate, align: "center", maxWidth: W - 160 },
      ...signatory(c, { x: cx, y: 118, line: C.slate, ink: C.ink, muted: C.slate }),
      ...verification(c, { x: W - 62 - 80, y: 58, size: 80, textX: W - 152, align: "right", ink: C.ink, accent: C.indigo, muted: C.slate, urlWidth: 250 }),
    ],
  };
}

/** Formal: cream paper, a gold double frame with corner marks, the logo centred and a seal. */
function formal(c: Ctx): Layout {
  const { t, l } = c;
  const cx = W / 2;
  const corner = (x: number, y: number): El => ({ k: "rect", x, y, w: 10, h: 10, fill: C.gold });
  return {
    bg: C.cream,
    els: [
      { k: "rect", x: 18, y: 18, w: W - 36, h: H - 36, stroke: C.gold, sw: 2.5 },
      { k: "rect", x: 28, y: 28, w: W - 56, h: H - 56, stroke: C.gold, sw: 0.8 },
      corner(18, 18),
      corner(W - 28, 18),
      corner(18, H - 28),
      corner(W - 28, H - 28),
      { k: "logo", x: cx - logoW(40) / 2, y: H - 100, h: 40 },
      { k: "text", text: t.association, x: cx, y: H - 120, size: 13, font: "regular", color: C.slate, align: "center", maxWidth: 360 },
      { k: "rect", x: cx - 46, y: H - 134, w: 36, h: 1, fill: C.gold },
      { k: "circle", x: cx, y: H - 133.5, r: 3, fill: C.gold },
      { k: "rect", x: cx + 10, y: H - 134, w: 36, h: 1, fill: C.gold },
      { k: "text", text: t.logo_text, x: W - 52, y: H - 62, size: 12, font: "bold", color: C.goldDeep, align: "right", maxWidth: 160 },
      { k: "text", text: "MADAR", x: 52, y: H - 62, size: 9, font: "latin", color: C.goldDeep },
      { k: "text", text: l.title, x: cx, y: H - 190, size: 44, font: "bold", color: "#1d1747", align: "center", maxWidth: W - 180 },
      { k: "text", text: l.intro, x: cx, y: H - 230, size: 16, font: "regular", color: C.slate, align: "center", maxWidth: W - 180 },
      { k: "text", text: l.name, x: cx, y: H - 287, size: 38, font: "bold", color: C.ink, align: "center", maxWidth: W - 200 },
      { k: "rect", x: cx - 130, y: H - 303, w: 260, h: 1, fill: C.gold },
      { k: "text", text: l.attended, x: cx, y: H - 340, size: 18, font: "bold", color: C.ink, align: "center", maxWidth: W - 180 },
      { k: "text", text: l.details, x: cx, y: H - 369, size: 14, font: "regular", color: C.slate, align: "center", maxWidth: W - 180 },
      { k: "circle", x: cx, y: 100, r: 40, fill: "#f1e3bd" },
      { k: "circle", x: cx, y: 100, r: 40, stroke: C.gold, sw: 1.5 },
      { k: "circle", x: cx, y: 100, r: 33, stroke: C.gold, sw: 0.6 },
      { k: "text", text: "CX", x: cx, y: 93, size: 20, font: "latin", color: C.goldDeep, align: "center" },
      ...signatory(c, { x: W - 185, y: 118, line: C.gold, ink: C.ink, muted: C.slate, lineW: 190 }),
      ...verification(c, { x: 70, y: 56, size: 76, textX: 160, align: "left", ink: C.ink, accent: C.goldDeep, muted: C.slate, urlWidth: 200 }),
    ],
  };
}

/** Modern: a solid indigo band on the reading side holds the brand and the title; the details sit beside it. */
function modern(c: Ctx): Layout {
  const { t, l } = c;
  const band = 250;
  const bx = W - 40; // text edge inside the band
  const xr = W - band - 50; // text edge of the main area
  return {
    bg: C.white,
    els: [
      { k: "rect", x: W - band, y: 0, w: band, h: H, fill: C.indigo },
      { k: "rect", x: W - band - 4, y: 0, w: 4, h: H, fill: C.mint },
      { k: "circle", x: W - 30, y: H - 20, r: 120, fill: C.white, o: 0.07 },
      { k: "circle", x: W - 190, y: 40, r: 90, stroke: C.white, sw: 1, o: 0.18 },
      { k: "circle", x: W - 190, y: 40, r: 130, stroke: C.white, sw: 1, o: 0.1 },
      { k: "logo", x: bx - logoW(42), y: H - 96, h: 42, white: true },
      { k: "text", text: t.logo_text, x: bx, y: H - 140, size: 28, font: "bold", color: C.white, align: "right", maxWidth: 190 },
      { k: "text", text: t.association, x: bx, y: H - 162, size: 11, font: "regular", color: "#dcd6ff", align: "right", maxWidth: 190 },
      { k: "text", text: l.title, x: bx, y: H - 262, size: 34, font: "bold", color: C.white, align: "right", maxWidth: 190 },
      { k: "rect", x: bx - 60, y: H - 280, w: 60, h: 3, fill: C.mint },
      { k: "text", text: "MADAR", x: bx, y: 40, size: 10, font: "latin", color: "#c9c1ff", align: "right" },
      { k: "circle", x: bx - 66, y: 44, r: 2.5, fill: C.cyan },
      { k: "circle", x: bx - 75, y: 44, r: 2.5, fill: C.violet },
      { k: "circle", x: bx - 84, y: 44, r: 2.5, fill: C.mint },
      { k: "text", text: l.intro, x: xr, y: H - 175, size: 16, font: "regular", color: C.slate, align: "right", maxWidth: 480 },
      { k: "text", text: l.name, x: xr, y: H - 232, size: 40, font: "bold", color: C.ink, align: "right", maxWidth: 480 },
      { k: "rect", x: xr - 160, y: H - 249, w: 160, h: 3, fill: C.cyan },
      { k: "text", text: l.attended, x: xr, y: H - 295, size: 18, font: "bold", color: C.ink, align: "right", maxWidth: 480 },
      { k: "text", text: l.details, x: xr, y: H - 325, size: 14, font: "regular", color: C.slate, align: "right", maxWidth: 480 },
      ...signatory(c, { x: xr, y: 132, line: C.slate, ink: C.ink, muted: C.slate, align: "right" }),
      ...verification(c, { x: 50, y: 50, size: 78, textX: 142, align: "left", ink: C.ink, accent: C.indigo, muted: C.slate, urlWidth: 190 }),
    ],
  };
}

const RENDER: Record<CertificateDesign, (c: Ctx) => Layout> = { classic, night, orbit, formal, modern };

/** The shapes of one certificate. `verifyUrl` is printed under the serial when given (the PDF). */
export function certificateLayout(t: CertificateTemplate, d: CertificateData, verifyUrl: string | null = null): Layout {
  return RENDER[isDesign(t.design) ? t.design : "classic"]({ t, l: certificateLines(t, d), url: verifyUrl });
}
