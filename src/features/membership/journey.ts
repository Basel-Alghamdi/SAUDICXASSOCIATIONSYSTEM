// Membership journey: pure rules (no I/O; unit-tested).
import { z } from "zod";
import { normalizeDigits } from "@/features/tickets/triage";

export type PlanKind = "individual" | "organization";

const phone = z
  .string()
  .transform((v) => normalizeDigits(v).replace(/[\s-]/g, ""))
  .pipe(z.string().regex(/^(\+?966|0)?5\d{8}$/, "رقم الجوال غير صحيح (مثال: 05XXXXXXXX)"))
  .transform((v) => `0${v.replace(/^(\+?966|0)/, "")}`);
const email = z.string().trim().toLowerCase().email("البريد الإلكتروني غير صحيح").max(200);
const text = (label: string, max = 200) => z.string().trim().min(2, `${label} مطلوب`).max(max);
const optional = (max = 300) => z.string().trim().max(max).optional().transform((v) => (v ? v : undefined));

export const SECTORS = ["حكومي", "مصرفي ومالي", "اتصالات وتقنية", "تجزئة", "صحي", "تعليمي", "سياحة وضيافة", "طاقة وصناعة", "غير ربحي", "أخرى"] as const;
export const CX_EXPERIENCE = ["أقل من سنة", "١–٣ سنوات", "٤–٧ سنوات", "٨–١٥ سنة", "أكثر من ١٥ سنة"] as const;
export const ORG_SIZES = ["١–٤٩", "٥٠–٢٤٩", "٢٥٠–٩٩٩", "١٠٠٠ فأكثر"] as const;
export const GENDERS = ["ذكر", "أنثى"] as const;

/** Whole years between an ISO birth date and today. */
export function ageOn(birthIso: string, today = new Date()): number {
  const [y, m, d] = birthIso.split("-").map(Number);
  let age = today.getUTCFullYear() - y;
  if (today.getUTCMonth() + 1 < m || (today.getUTCMonth() + 1 === m && today.getUTCDate() < d)) age--;
  return age;
}

// The fields the association asks every individual for (its list for the hackathon teams): first and family name,
// English name (optional), national ID or iqama, mobile, date of birth, gender (optional), email, consent, newsletter.
const nationalId = z
  .string()
  .transform((v) => normalizeDigits(v).replace(/[\s-]/g, ""))
  .pipe(z.string().regex(/^[12]\d{9}$/, "رقم الهوية أو الإقامة ١٠ أرقام يبدأ بـ 1 أو 2"));
const birthDate = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "تاريخ الميلاد مطلوب")
  .refine((v) => !Number.isNaN(Date.parse(v)) && ageOn(v) >= 15 && ageOn(v) <= 100, "تاريخ الميلاد غير صحيح");
const blankToUndefined = (v: unknown) => (v === "" || v === null ? undefined : v);

export const IndividualApplicationSchema = z.object({
  full_name: text("الاسم الكامل", 120),
  name_en: optional(120),
  national_id: nationalId,
  birth_date: birthDate,
  gender: z.preprocess(blankToUndefined, z.enum(GENDERS, { message: "اختر الجنس" }).optional()),
  email,
  phone,
  city: text("المدينة", 60),
  job_title: text("المسمى الوظيفي", 120),
  employer: text("جهة العمل", 160),
  sector: z.enum(SECTORS, { message: "اختر القطاع" }),
  cx_experience: z.enum(CX_EXPERIENCE, { message: "اختر سنوات الخبرة" }),
  linkedin: optional(300),
  motivation: optional(1000),
  newsletter: z.boolean().optional(),
  agree: z.literal(true, { message: "يجب الموافقة على الشروط والأحكام" }),
});

export const OrganizationApplicationSchema = z.object({
  org_name: text("اسم المنشأة", 160),
  cr_number: z
    .string()
    .transform((v) => normalizeDigits(v).replace(/\s/g, ""))
    .pipe(z.string().regex(/^\d{10}$/, "الرقم الموحد للمنشأة ١٠ أرقام")),
  sector: z.enum(SECTORS, { message: "اختر القطاع" }),
  city: text("المدينة", 60),
  employees: z.enum(ORG_SIZES, { message: "اختر عدد الموظفين" }),
  contact_name: text("اسم مسؤول التواصل", 120),
  contact_title: text("منصب مسؤول التواصل", 120),
  email,
  phone,
  motivation: optional(1000),
  agree: z.literal(true, { message: "يجب الموافقة على الشروط والأحكام" }),
});

export type IndividualApplication = z.infer<typeof IndividualApplicationSchema>;
export type OrganizationApplication = z.infer<typeof OrganizationApplicationSchema>;

/** The plans whose applicants must add a LinkedIn link (the association: «وتشمل للسفير الصورة الشخصية ورابط LinkedIn»). */
export const LINKEDIN_REQUIRED = new Set(["AMBASSADOR"]);

export function parseApplication(kind: PlanKind, raw: Record<string, unknown>, planCode?: string) {
  if (kind === "organization") return OrganizationApplicationSchema.safeParse(raw);
  if (!planCode || !LINKEDIN_REQUIRED.has(planCode)) return IndividualApplicationSchema.safeParse(raw);
  return IndividualApplicationSchema.superRefine((d, ctx) => {
    if (!d.linkedin || !/linkedin\.com\//i.test(d.linkedin))
      ctx.addIssue({ code: "custom", path: ["linkedin"], message: "رابط لينكدإن مطلوب لعضوية السفير (مثال: linkedin.com/in/…)" });
  }).safeParse(raw);
}

/** Applicant name / email / phone, whatever the kind of plan. */
export function applicantOf(kind: PlanKind, data: IndividualApplication | OrganizationApplication) {
  return kind === "organization"
    ? { name: (data as OrganizationApplication).contact_name, org: (data as OrganizationApplication).org_name, email: data.email, phone: data.phone }
    : { name: (data as IndividualApplication).full_name, org: null, email: data.email, phone: data.phone };
}

// ---------------------------------------------------------------------------
// Amounts, periods, statuses
// ---------------------------------------------------------------------------
export function amountDue(planPrice: number | null, agreedAmount: number | null): number | null {
  if (agreedAmount !== null && agreedAmount !== undefined) return agreedAmount;
  return planPrice;
}

export const APPLICATION_STATUS: Record<string, { label: string; tone: "amber" | "blue" | "green" | "slate" | "violet" }> = {
  submitted: { label: "بانتظار المراجعة", tone: "amber" },
  under_review: { label: "قيد المراجعة", tone: "amber" },
  awaiting_board: { label: "بانتظار موافقة المجلس", tone: "violet" },
  awaiting_payment: { label: "بانتظار الدفع", tone: "blue" },
  approved: { label: "مقبول", tone: "blue" },
  completed: { label: "مكتمل — العضوية مفعّلة", tone: "green" },
  rejected: { label: "معتذر عنه", tone: "slate" },
  cancelled: { label: "ملغي", tone: "slate" },
  draft: { label: "مسودة", tone: "slate" },
};

/** Applicant-facing progress: استلام ← مراجعة ← دفع ← تفعيل (0–4 steps complete). */
export function journeyStep(status: string): number {
  switch (status) {
    case "submitted":
    case "under_review":
      return 1;
    case "awaiting_board":
      return 1;
    case "awaiting_payment":
    case "approved":
      return 2;
    case "completed":
      return 4;
    default:
      return 0;
  }
}

/** What approval leads to: board approval first for plans that need it. */
export function statusAfterReview(requiresBoard: boolean, boardApproved: boolean): "awaiting_board" | "awaiting_payment" {
  return requiresBoard && !boardApproved ? "awaiting_board" : "awaiting_payment";
}

export function addMonthsIso(isoDate: string, months: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.toISOString().slice(0, 10);
}

/** New membership: today → today + duration (minus one day). */
export function newPeriod(today: string, durationMonths: number): { starts_at: string; ends_at: string } {
  const end = new Date(`${addMonthsIso(today, durationMonths)}T00:00:00Z`);
  end.setUTCDate(end.getUTCDate() - 1);
  return { starts_at: today, ends_at: end.toISOString().slice(0, 10) };
}

/** Renewal: extends from the later of today and the current end date (no days lost for early renewals). */
export function renewalEnd(today: string, currentEnd: string | null, durationMonths: number): string {
  const base = currentEnd && currentEnd > today ? currentEnd : today;
  return addMonthsIso(base, durationMonths);
}

// ---------------------------------------------------------------------------
// Renewal reminders
// ---------------------------------------------------------------------------
export const REMINDER_WINDOW_DAYS = 30;
export const REMINDER_REPEAT_DAYS = 14;

/** Remind active memberships ending within 30 days, at most once every 14 days. */
export function shouldRemind(opts: { today: string; endsAt: string | null; status: string; lastReminderAt: string | null }): boolean {
  if (opts.status !== "active" || !opts.endsAt) return false;
  const days = Math.round((Date.parse(`${opts.endsAt}T00:00:00Z`) - Date.parse(`${opts.today}T00:00:00Z`)) / 86400000);
  if (days < 0 || days > REMINDER_WINDOW_DAYS) return false;
  if (!opts.lastReminderAt) return true;
  return Date.parse(`${opts.today}T00:00:00Z`) - Date.parse(opts.lastReminderAt) >= REMINDER_REPEAT_DAYS * 86400000;
}
