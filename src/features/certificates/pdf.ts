import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import { PDFDocument, rgb, type PDFImage, type PDFPage, type RGB } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import QRCode from "qrcode";
import { visualRuns } from "./bidi";
import { LOGO_ASPECT, PAGE, certificateLayout } from "./designs";
import type { CertificateData, CertificateTemplate } from "./template";

// Landscape A4 certificate in one of the Madar designs (shapes from ./designs.ts, shared with the HTML preview). Text is shaped with fontkit (correct Arabic joining) and drawn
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

// The association's official logo, high-res for print (transparent): indigo for light designs, white for dark ones.
const LOGO_FILES = { dark: "public/brand/cxa-logo-indigo.png", white: "public/brand/cxa-logo-white.png" };
const logoPngs: { dark?: Buffer; white?: Buffer } = {};
const loadLogo = (k: "dark" | "white") => (logoPngs[k] ??= readFileSync(path.join(process.cwd(), LOGO_FILES[k])));

const hex = (h: string) => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);

const QR_INK = hex("#0b1030");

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
      if (qr.modules.get(r, c)) page.drawRectangle({ x: x + c * cell, y: y + size - (r + 1) * cell, width: cell + 0.2, height: cell + 0.2, color: QR_INK });
}

export async function renderCertificatePdf(t: CertificateTemplate, d: CertificateData, verifyUrl: string): Promise<Uint8Array> {
  const f = loadFonts();
  const doc = await PDFDocument.create();
  doc.setTitle(`${t.title} — ${d.recipient_name}`);
  doc.setAuthor(t.association);
  doc.setSubject(d.program_title);
  doc.setCreator("Madar");
  const { W, H } = PAGE;
  const page = doc.addPage([W, H]);
  const layout = certificateLayout(t, d, verifyUrl);
  const logos: { dark?: PDFImage; white?: PDFImage } = {};

  page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: hex(layout.bg) });
  for (const el of layout.els) {
    if (el.k === "rect") {
      page.drawRectangle({
        x: el.x, y: el.y, width: el.w, height: el.h,
        color: el.fill ? hex(el.fill) : undefined,
        borderColor: el.stroke ? hex(el.stroke) : undefined,
        borderWidth: el.stroke ? (el.sw ?? 1) : undefined,
        opacity: el.o, borderOpacity: el.o,
      });
    } else if (el.k === "circle") {
      page.drawCircle({
        x: el.x, y: el.y, size: el.r,
        color: el.fill ? hex(el.fill) : undefined,
        borderColor: el.stroke ? hex(el.stroke) : undefined,
        borderWidth: el.stroke ? (el.sw ?? 1) : undefined,
        opacity: el.o, borderOpacity: el.o,
      });
    } else if (el.k === "text") {
      draw(page, el.text, { x: el.x, y: el.y, size: el.size, font: f[el.font], color: hex(el.color), align: el.align, maxWidth: el.maxWidth });
    } else if (el.k === "logo") {
      const key = el.white ? "white" : "dark";
      const img = (logos[key] ??= await doc.embedPng(loadLogo(key)));
      page.drawImage(img, { x: el.x, y: el.y, width: LOGO_ASPECT * el.h, height: el.h });
    } else {
      drawQr(page, verifyUrl, el.x, el.y, el.size);
    }
  }

  return doc.save();
}
