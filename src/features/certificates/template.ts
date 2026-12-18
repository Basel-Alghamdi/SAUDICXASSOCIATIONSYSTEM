// Certificate template: admin-editable texts (stored in settings.certificate_template). Pure; unit-tested.
import { z } from "zod";

/** The certificate designs the admin can choose from (layouts in ./designs.ts). */
export const DESIGNS = ["classic", "night", "orbit", "formal", "modern"] as const;
export type CertificateDesign = (typeof DESIGNS)[number];
export const isDesign = (v: unknown): v is CertificateDesign => typeof v === "string" && (DESIGNS as readonly string[]).includes(v);

/** Arabic names (also the keys for t() in the editor). */
export const DESIGN_NAMES: Record<CertificateDesign, string> = {
  classic: "كلاسيكي",
  night: "ليلي",
  orbit: "مداري",
  formal: "رسمي",
  modern: "عصري",
};

export type CertificateTemplate = {
  design: CertificateDesign;
  title: string;
  association: string;
  logo_text: string;
  signatory_name: string;
  signatory_title: string;
};

export const DEFAULT_TEMPLATE: CertificateTemplate = {
  design: "classic",
  title: "شهادة حضور",
  association: "جمعية تجربة العميل",
  logo_text: "مدار",
  signatory_name: "رئيس مجلس الإدارة",
  signatory_title: "جمعية تجربة العميل",
};

const field = (label: string, max: number) => z.string().trim().min(2, `${label} مطلوب`).max(max, `${label} طويل`);

export const TemplateSchema = z.object({
  design: z.custom<CertificateDesign>(isDesign, "اختر تصميماً من القائمة."),
  title: field("عنوان الشهادة", 60),
  association: field("اسم الجمعية", 80),
  logo_text: field("نص الشعار", 20),
  signatory_name: field("اسم المعتمِد", 60),
  signatory_title: field("صفة المعتمِد", 80),
});

/** Stored JSON → a complete template (unknown/missing keys fall back to the defaults; certificates issued
 * before designs existed have no `design` and stay «classic», exactly as they were printed). */
export function normalizeTemplate(raw: unknown): CertificateTemplate {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const pick = (k: Exclude<keyof CertificateTemplate, "design">) => (typeof r[k] === "string" && (r[k] as string).trim() ? (r[k] as string).trim() : DEFAULT_TEMPLATE[k]);
  return {
    design: isDesign(r.design) ? r.design : DEFAULT_TEMPLATE.design,
    title: pick("title"),
    association: pick("association"),
    logo_text: pick("logo_text"),
    signatory_name: pick("signatory_name"),
    signatory_title: pick("signatory_title"),
  };
}

/** True when the editor's values match the saved template (fields compared trimmed, as saving trims them).
 * Drives the «محفوظ» / «غير محفوظ» badge on the template page. */
export function isSavedTemplate(current: CertificateTemplate, saved: CertificateTemplate): boolean {
  return (Object.keys(saved) as (keyof CertificateTemplate)[]).every((k) => current[k].trim() === saved[k].trim());
}

export type CertificateData = {
  serial: string;
  verify_code: string;
  recipient_name: string;
  program_title: string;
  cpd_hours: number;
  event_date: string; // YYYY-MM-DD
  kind_label: string;
};

const dateFmt = new Intl.DateTimeFormat("ar-SA-u-nu-latn-ca-gregory", { timeZone: "Asia/Riyadh", day: "numeric", month: "long", year: "numeric" });
export const certificateDate = (ymd: string) => dateFmt.format(new Date(`${ymd}T12:00:00+03:00`));

export function hoursLabel(h: number): string {
  const n = Number.isInteger(h) ? String(h) : h.toFixed(1);
  if (h === 1) return "ساعة واحدة";
  if (h === 2) return "ساعتان";
  return h >= 3 && h <= 10 ? `${n} ساعات` : `${n} ساعة`;
}

/** The text lines printed on the certificate (shared by the PDF and the live HTML preview). */
export function certificateLines(t: CertificateTemplate, d: CertificateData) {
  return {
    title: t.title,
    intro: `تمنح ${t.association} هذه الشهادة إلى`,
    name: d.recipient_name,
    attended: `تقديراً لحضور ${d.kind_label} «${d.program_title}»`,
    details: `بتاريخ ${certificateDate(d.event_date)}، بواقع ${hoursLabel(d.cpd_hours)} تطوير مهني (CPD).`,
    serial: d.serial,
  };
}

/** Sum of CPD hours of certificates issued in the given Riyadh year. */
export function cpdHoursInYear(certs: { cpd_hours: number | string; event_date: string }[], year: number): number {
  return certs.filter((c) => c.event_date.startsWith(String(year))).reduce((s, c) => s + Number(c.cpd_hours || 0), 0);
}
