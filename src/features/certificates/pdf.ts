import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import { PDFDocument, rgb, type PDFPage, type RGB } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import QRCode from "qrcode";
import { visualRuns } from "./bidi";
import { certificateLines, type CertificateData, type CertificateTemplate } from "./template";

// Landscape A4 certificate in the Madar design system. Text is shaped with fontkit (correct Arabic joining) and drawn
// as vector paths, so it renders the same in every PDF viewer without embedding fonts.

type Font = {
  unitsPerEm: number;
  layout: (s: string) => {
    glyphs: { path: { commands: { command: string; args: number[] }[] } }[];
    positions: { xAdvance: number; xOffset: number; yOffset: number }[];
  };
};

const FONT_DIR = path.join(process.cwd(), "src/features/certificates/fonts");
let fonts: { regular: Font; bold: Font; latin: Font } | null = null;
function loadFonts() {
  if (!fonts) {
    const load = (f: string) => fontkit.create(readFileSync(path.join(FONT_DIR, f))) as unknown as Font;
    fonts = { regular: load("FavoritArabic-400.ttf"), bold: load("FavoritArabic-900.ttf"), latin: load("CocoGothic-900.ttf") };
  }
  return fonts;
}

// The association's logo (black + purple dot, transparent), high-res for print.
const LOGO_FILE = path.join(process.cwd(), "public/brand/cx-logo-hd.png");
let logoPng: Buffer | null = null;
const loadLogo = () => (logoPng ??= readFileSync(LOGO_FILE));

const C = {
  night: rgb(0x04 / 255, 0x05 / 255, 0x0d / 255),
  snow: rgb(0xf5 / 255, 0xfb / 255, 0xff / 255),
  indigo: rgb(0x5a / 255, 0x3c / 255, 0xf0 / 255),
  indigoDeep: rgb(0x2a / 255, 0x17 / 255, 0x85 / 255),
  cyan: rgb(0x19 / 255, 0xb7 / 255, 0xd9 / 255),
  violet: rgb(0xb9 / 255, 0xa0 / 255, 0xff / 255),
  ink: rgb(0x0b / 255, 0x10 / 255, 0x30 / 255),
  slate: rgb(0x3b / 255, 0x44 / 255, 0x68 / 255),
  cream: rgb(0xff / 255, 0xea / 255, 0xb0 / 255),
};

const CMD: Record<string, string> = { moveTo: "M", lineTo: "L", quadraticCurveTo: "Q", bezierCurveTo: "C", closePath: "Z" };

/** One line of text → an SVG path (y-down, origin at the baseline start) and its width in points. */
function textPath(text: string, size: number, font: Font): { d: string; width: number } {
  const scale = size / font.unitsPerEm;
  let x = 0;
  const parts: string[] = [];
  for (const run of visualRuns(text)) {
    const laid = font.layout(run.text);
    laid.glyphs.forEach((g, i) => {
      const p = laid.positions[i];
      const ox = x + p.xOffset * scale;
      const oy = p.yOffset * scale;
      for (const c of g.path.commands) {
        const a = c.args.map((v, j) => (j % 2 === 0 ? ox + v * scale : -(oy + v * scale)));
        parts.push(CMD[c.command] + a.map((n) => n.toFixed(2)).join(" "));
      }
      x += p.xAdvance * scale;
    });
  }
  return { d: parts.join(" "), width: x };
}

type Align = "center" | "right" | "left";
function draw(page: PDFPage, text: string, o: { x: number; y: number; size: number; font: Font; color: RGB; align?: Align; maxWidth?: number }) {
  let size = o.size;
  let t = textPath(text, size, o.font);
  if (o.maxWidth && t.width > o.maxWidth) {
    size = Math.max(8, (size * o.maxWidth) / t.width);
    t = textPath(text, size, o.font);
  }
  const x = o.align === "center" ? o.x - t.width / 2 : o.align === "right" ? o.x - t.width : o.x;
  if (t.d) page.drawSvgPath(t.d, { x, y: o.y, color: o.color });
  return t.width;
}

function drawQr(page: PDFPage, text: string, x: number, y: number, size: number) {
  const qr = QRCode.create(text, { errorCorrectionLevel: "M" });
  const n = qr.modules.size;
  const cell = size / n;
  page.drawRectangle({ x: x - 6, y: y - 6, width: size + 12, height: size + 12, color: rgb(1, 1, 1) });
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++)
      if (qr.modules.get(r, c)) page.drawRectangle({ x: x + c * cell, y: y + size - (r + 1) * cell, width: cell + 0.2, height: cell + 0.2, color: C.ink });
}

export async function renderCertificatePdf(t: CertificateTemplate, d: CertificateData, verifyUrl: string): Promise<Uint8Array> {
  const f = loadFonts();
  const doc = await PDFDocument.create();
  doc.setTitle(`${t.title} — ${d.recipient_name}`);
  doc.setAuthor(t.association);
  doc.setSubject(d.program_title);
  doc.setCreator("Madar");
  const W = 842;
  const H = 595;
  const page = doc.addPage([W, H]);
  const L = certificateLines(t, d);

  // Ground + frame
  page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: C.snow });
  page.drawRectangle({ x: 0, y: H - 14, width: W, height: 14, color: C.indigo });
  page.drawRectangle({ x: 0, y: 0, width: W, height: 6, color: C.cyan });
  page.drawRectangle({ x: 24, y: 24, width: W - 48, height: H - 62, borderColor: C.violet, borderWidth: 1.2 });
  const logo = await doc.embedPng(loadLogo());
  const logoH = 46;
  const logoW = (logo.width / logo.height) * logoH;
  page.drawImage(logo, { x: W - 44 - logoW, y: H - 105, width: logoW, height: logoH });

  // Header (association logo, then logo text + association name to its left, top right)
  draw(page, t.logo_text, { x: W - 136, y: H - 80, size: 30, font: f.bold, color: C.ink, align: "right", maxWidth: 220 });
  draw(page, t.association, { x: W - 136, y: H - 102, size: 12, font: f.regular, color: C.slate, align: "right", maxWidth: 260 });
  draw(page, "MADAR", { x: 60, y: H - 78, size: 10, font: f.latin, color: C.indigo });

  // Body
  draw(page, L.title, { x: W / 2, y: H - 175, size: 46, font: f.bold, color: C.indigoDeep, align: "center", maxWidth: W - 160 });
  draw(page, L.intro, { x: W / 2, y: H - 222, size: 17, font: f.regular, color: C.slate, align: "center", maxWidth: W - 160 });
  draw(page, L.name, { x: W / 2, y: H - 280, size: 38, font: f.bold, color: C.ink, align: "center", maxWidth: W - 180 });
  page.drawRectangle({ x: W / 2 - 120, y: H - 298, width: 240, height: 2, color: C.cyan });
  draw(page, L.attended, { x: W / 2, y: H - 340, size: 19, font: f.bold, color: C.ink, align: "center", maxWidth: W - 160 });
  draw(page, L.details, { x: W / 2, y: H - 372, size: 15, font: f.regular, color: C.slate, align: "center", maxWidth: W - 160 });

  // Signatory (bottom right)
  page.drawRectangle({ x: W - 290, y: 128, width: 200, height: 1, color: C.slate });
  draw(page, t.signatory_name, { x: W - 190, y: 104, size: 15, font: f.bold, color: C.ink, align: "center", maxWidth: 220 });
  draw(page, t.signatory_title, { x: W - 190, y: 84, size: 11, font: f.regular, color: C.slate, align: "center", maxWidth: 240 });

  // Verification (bottom left): QR + serial
  drawQr(page, verifyUrl, 62, 60, 82);
  draw(page, "امسح للتحقق من الشهادة", { x: 160, y: 122, size: 11, font: f.bold, color: C.ink, align: "left" });
  draw(page, L.serial, { x: 160, y: 102, size: 11, font: f.latin, color: C.indigo, align: "left" });
  draw(page, verifyUrl.replace(/^https?:\/\//, ""), { x: 160, y: 84, size: 7.5, font: f.latin, color: C.slate, align: "left", maxWidth: 330 });

  return doc.save();
}
