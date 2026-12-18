import type { CSSProperties } from "react";
import { LOGO_ASPECT, PAGE, certificateLayout, type El } from "./designs";
import type { CertificateData, CertificateTemplate } from "./template";

// The same CX logo files the PDF prints (black + purple dot, and its white twin for dark designs).
const LOGO = { dark: "/brand/cx-logo-hd.png", white: "/brand/cx-logo-hd-white.png" };
const { W } = PAGE;
/** PDF points → container-width units, so the preview scales with its box. */
const u = (pt: number) => `${(pt / W) * 100}cqw`;
// Where the baseline sits above the bottom of a line-height:1 box (font metrics): text is shifted down by it so
// its baseline lands on the same y as in the PDF.
const BASELINE = { regular: "0.15em", bold: "0.15em", latin: "0.125em" };
const FONT: Record<"regular" | "bold" | "latin", CSSProperties> = {
  regular: { fontFamily: "var(--font-sans)", fontWeight: 400 },
  bold: { fontFamily: "var(--font-sans)", fontWeight: 900 },
  latin: { fontFamily: "var(--font-latin)", fontWeight: 900 },
};

/** A stand-in QR (the real one, with the verification link, is drawn in the PDF). */
function QrMark({ size }: { size: number }) {
  const n = 21;
  const finder = (r: number, c: number) => {
    for (const [r0, c0] of [[0, 0], [0, n - 7], [n - 7, 0]]) {
      const y = r - r0;
      const x = c - c0;
      if (y >= 0 && y < 7 && x >= 0 && x < 7) return y === 0 || y === 6 || x === 0 || x === 6 || (y >= 2 && y <= 4 && x >= 2 && x <= 4);
    }
    return null;
  };
  let d = "";
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++) if (finder(r, c) ?? (r * 7 + c * 13 + r * c) % 5 < 2) d += `M${c} ${r}h1v1h-1z`;
  return (
    <svg viewBox={`0 0 ${n} ${n}`} width="100%" height="100%" aria-hidden style={{ width: u(size), height: u(size) }}>
      <path d={d} fill="#0b1030" />
    </svg>
  );
}

function Shape({ el }: { el: El }) {
  switch (el.k) {
    case "rect":
      return (
        <div
          className="absolute box-border"
          style={{ left: u(el.x), bottom: u(el.y), width: u(el.w), height: u(el.h), background: el.fill, border: el.stroke ? `${u(el.sw ?? 1)} solid ${el.stroke}` : undefined, opacity: el.o }}
        />
      );
    case "circle":
      return (
        <div
          className="absolute box-border rounded-full"
          style={{ left: u(el.x - el.r), bottom: u(el.y - el.r), width: u(2 * el.r), height: u(2 * el.r), background: el.fill, border: el.stroke ? `${u(el.sw ?? 1)} solid ${el.stroke}` : undefined, opacity: el.o }}
        />
      );
    case "text": {
      const pos: CSSProperties = el.align === "right" ? { right: u(W - el.x) } : { left: u(el.x) };
      return (
        <p
          dir="auto"
          className="absolute overflow-hidden text-ellipsis whitespace-nowrap"
          style={{
            ...pos,
            ...FONT[el.font],
            bottom: u(el.y),
            fontSize: u(el.size),
            lineHeight: 1,
            color: el.color,
            maxWidth: el.maxWidth ? u(el.maxWidth) : undefined,
            transform: `translate(${el.align === "center" ? "-50%" : "0"}, ${BASELINE[el.font]})`,
          }}
        >
          {el.text}
        </p>
      );
    }
    case "logo":
      return (
        <span
          role="img"
          aria-label="جمعية تجربة العميل"
          className="absolute bg-contain bg-no-repeat"
          style={{ left: u(el.x), bottom: u(el.y), width: u(LOGO_ASPECT * el.h), height: u(el.h), backgroundImage: `url(${el.white ? LOGO.white : LOGO.dark})` }}
        />
      );
    case "qr":
      return (
        <div className="absolute bg-white" style={{ left: u(el.x - 6), bottom: u(el.y - 6), padding: u(6) }}>
          <QrMark size={el.size} />
        </div>
      );
  }
}

/** HTML twin of the PDF certificate (landscape A4): it draws the same shapes as the PDF, so what you see is what prints. */
export function CertificatePreview({ t, d }: { t: CertificateTemplate; d: CertificateData }) {
  const layout = certificateLayout(t, d);
  return (
    <div
      dir="rtl"
      className="relative aspect-[842/595] w-full overflow-hidden rounded-md ring-1 ring-line"
      style={{ containerType: "inline-size", background: layout.bg }}
    >
      {layout.els.map((el, i) => (
        <Shape key={i} el={el} />
      ))}
    </div>
  );
}
