import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { PDFDocument, PDFName, PDFRawStream } from "pdf-lib";

vi.mock("server-only", () => ({}));
const { renderCertificatePdf } = await import("./pdf");
const { DEFAULT_TEMPLATE } = await import("./template");
const { LOGO_ASPECT } = await import("./designs");

describe("certificate PDF", () => {
  it("prints the association logo", async () => {
    const bytes = await renderCertificatePdf(
      DEFAULT_TEMPLATE,
      { serial: "CX-CERT-2026-0001", verify_code: "abc", recipient_name: "نورة الشهري", program_title: "ورشة", cpd_hours: 2, event_date: "2026-12-18", kind_label: "ورشة عمل" },
      "https://x.test/verify/abc",
    );
    const doc = await PDFDocument.load(bytes);
    const images = doc.context
      .enumerateIndirectObjects()
      .filter(([, o]) => o instanceof PDFRawStream && o.dict.get(PDFName.of("Subtype")) === PDFName.of("Image"));
    expect(images.length).toBeGreaterThan(0);
  });

  it.each(["classic", "night", "orbit", "formal", "modern"] as const)("renders the «%s» design as one landscape A4 page", async (design) => {
    const bytes = await renderCertificatePdf(
      { ...DEFAULT_TEMPLATE, design },
      { serial: "CX-CERT-2026-0001", verify_code: "abc", recipient_name: "نورة الشهري", program_title: "ورشة", cpd_hours: 2, event_date: "2026-12-18", kind_label: "ورشة عمل" },
      "https://x.test/verify/abc",
    );
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
    expect(doc.getPage(0).getSize()).toEqual({ width: 842, height: 595 });
  });

  it("has a print-quality white logo for the dark designs", () => {
    const preview = readFileSync(path.join(process.cwd(), "src/features/certificates/CertificatePreview.tsx"), "utf8");
    expect(preview).toContain("/brand/cxa-logo-white.png");
    const png = readFileSync(path.join(process.cwd(), "public/brand/cxa-logo-white.png"));
    expect(png.subarray(1, 4).toString()).toBe("PNG");
    expect(png.readUInt32BE(16)).toBe(3000); // same size as cxa-logo-indigo.png
    expect(png.readUInt32BE(20)).toBe(646);
  });

  it("uses the same logo file as the live preview, drawn at the file's own ratio", () => {
    const preview = readFileSync(path.join(process.cwd(), "src/features/certificates/CertificatePreview.tsx"), "utf8");
    expect(preview).toContain("/brand/cxa-logo-indigo.png");
    const png = readFileSync(path.join(process.cwd(), "public/brand/cxa-logo-indigo.png"));
    expect(png.subarray(1, 4).toString()).toBe("PNG");
    expect(LOGO_ASPECT).toBeCloseTo(png.readUInt32BE(16) / png.readUInt32BE(20), 6);
  });
});
