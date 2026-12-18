// Programs & events: pure rules (no I/O; unit-tested).
import { z } from "zod";
import { normalizeDigits } from "@/features/tickets/triage";
import { intlLocale, type Locale } from "@/lib/i18n";

export const EVENT_KINDS = {
  program: "برنامج",
  event: "فعالية",
  workshop: "ورشة عمل",
  dialogue: "جلسة حوارية",
} as const;
export type EventKind = keyof typeof EVENT_KINDS;

export const EVENT_MODES = { in_person: "حضوري", online: "عن بُعد" } as const;
export type EventMode = keyof typeof EVENT_MODES;

export const AUDIENCES = { public: "مفتوحة للجميع", members: "للأعضاء فقط" } as const;
export type Audience = keyof typeof AUDIENCES;

export const REG_STATUS = {
  pending: { label: "بانتظار المراجعة", tone: "amber" },
  accepted: { label: "مقبول", tone: "green" },
  waitlisted: { label: "قائمة الانتظار", tone: "blue" },
  declined: { label: "معتذر عنه", tone: "rose" },
  cancelled: { label: "ملغي", tone: "slate" },
} as const;
export type RegStatus = keyof typeof REG_STATUS;

export type EventRow = {
  id: string;
  slug: string;
  kind: EventKind;
  title: string;
  description: string;
  starts_at: string;
  ends_at: string | null;
  mode: EventMode;
  location: string | null;
  online_url: string | null;
  capacity: number | null;
  cpd_hours: number;
  registration_open: boolean;
  audience: Audience;
  auto_accept: boolean;
  reminder_sent_at: string | null;
  certificates_issued_at: string | null;
  is_demo: boolean;
  created_at: string;
};

export type RegistrationRow = {
  id: string;
  event_id: string;
  member_id: string | null;
  name: string;
  email: string;
  phone: string | null;
  is_member: boolean;
  status: RegStatus;
  public_token: string;
  checkin_token: string;
  checked_in_at: string | null;
  reminder_sent_at: string | null;
  is_demo: boolean;
  created_at: string;
};

const RIYADH_OFFSET = "+03:00";

/** "2026-12-20" + "18:30" (Riyadh local, from the form) → ISO instant. */
export function riyadhLocalToIso(date: string, time: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return null;
  const d = new Date(`${date}T${time}:00${RIYADH_OFFSET}`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** ISO instant → { date: "YYYY-MM-DD", time: "HH:MM" } in Riyadh, for prefilling the form. */
export function isoToRiyadhLocal(iso: string): { date: string; time: string } {
  const d = new Date(new Date(iso).getTime() + 3 * 3600_000).toISOString();
  return { date: d.slice(0, 10), time: d.slice(11, 16) };
}

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : null));
const intOrNull = z
  .string()
  .optional()
  .transform((v) => (v ? normalizeDigits(v).trim() : ""))
  .pipe(z.string().regex(/^\d*$/, "السعة رقم صحيح"))
  .transform((v) => (v ? Number(v) : null))
  .refine((v) => v === null || (v > 0 && v <= 100000), "السعة يجب أن تكون أكبر من صفر");

export const EventFormSchema = z
  .object({
    kind: z.enum(Object.keys(EVENT_KINDS) as [EventKind, ...EventKind[]], { message: "اختر النوع" }),
    title: z.string().trim().min(3, "العنوان قصير").max(200),
    description: z.string().trim().max(4000).default(""),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "اختر التاريخ"),
    time: z.string().regex(/^\d{2}:\d{2}$/, "اختر الوقت"),
    duration_hours: z
      .string()
      .optional()
      .transform((v) => Number(normalizeDigits(v ?? "") || 2))
      .refine((v) => Number.isFinite(v) && v > 0 && v <= 24 * 30, "المدة غير صحيحة"),
    mode: z.enum(["in_person", "online"], { message: "اختر طريقة الحضور" }),
    location: optionalText(300),
    online_url: optionalText(500).refine((v) => v === null || /^https?:\/\//.test(v), "رابط الاجتماع يبدأ بـ https://"),
    capacity: intOrNull,
    cpd_hours: z
      .string()
      .optional()
      .transform((v) => Number(normalizeDigits(v ?? "") || 0))
      .refine((v) => Number.isFinite(v) && v >= 0 && v <= 200, "ساعات التطوير بين 0 و200"),
    registration_open: z.boolean(),
    audience: z.enum(["public", "members"]),
    auto_accept: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (v.mode === "in_person" && !v.location) ctx.addIssue({ code: "custom", path: ["location"], message: "اكتب المكان" });
    if (v.mode === "online" && !v.online_url) ctx.addIssue({ code: "custom", path: ["online_url"], message: "أضف رابط الاجتماع" });
  });
export type EventForm = z.infer<typeof EventFormSchema>;

/** Form → columns for events insert/update. */
export function eventColumns(f: EventForm) {
  const starts = riyadhLocalToIso(f.date, f.time)!;
  const ends = new Date(new Date(starts).getTime() + f.duration_hours * 3600_000).toISOString();
  return {
    kind: f.kind,
    title: f.title,
    description: f.description,
    starts_at: starts,
    ends_at: ends,
    mode: f.mode,
    location: f.mode === "in_person" ? f.location : null,
    online_url: f.mode === "online" ? f.online_url : null,
    capacity: f.capacity,
    cpd_hours: f.cpd_hours,
    registration_open: f.registration_open,
    audience: f.audience,
    auto_accept: f.auto_accept,
  };
}

const phone = z
  .string()
  .optional()
  .transform((v) => normalizeDigits(v ?? "").replace(/[\s-]/g, ""))
  .pipe(z.string().regex(/^$|^(\+?966|0)?5\d{8}$/, "رقم الجوال غير صحيح (مثال: 05XXXXXXXX)"))
  .transform((v) => (v ? `0${v.replace(/^(\+?966|0)/, "")}` : null));

export const RegistrationSchema = z.object({
  name: z.string().trim().min(2, "الاسم مطلوب").max(120),
  email: z.string().trim().toLowerCase().email("البريد الإلكتروني غير صحيح").max(200),
  phone,
  is_member: z.boolean(),
});
export type RegistrationInput = z.infer<typeof RegistrationSchema>;

/**
 * Status for a new registration:
 * - manual events → pending (an admin accepts or declines),
 * - auto-accept → accepted while seats remain, then waitlisted.
 */
export function initialStatus(ev: Pick<EventRow, "auto_accept" | "capacity">, acceptedCount: number): RegStatus {
  if (!ev.auto_accept) return "pending";
  return hasSeat(ev, acceptedCount) ? "accepted" : "waitlisted";
}

export function hasSeat(ev: Pick<EventRow, "capacity">, acceptedCount: number): boolean {
  return ev.capacity === null || acceptedCount < ev.capacity;
}

export function seatsLeft(ev: Pick<EventRow, "capacity">, acceptedCount: number): number | null {
  return ev.capacity === null ? null : Math.max(0, ev.capacity - acceptedCount);
}

/** Why registration is closed, or null when someone can register now. */
export function registrationBlocker(ev: Pick<EventRow, "registration_open" | "starts_at">, now = new Date()): string | null {
  if (!ev.registration_open) return "التسجيل مغلق لهذه الفعالية.";
  if (new Date(ev.starts_at).getTime() <= now.getTime()) return "انتهى موعد التسجيل؛ الفعالية بدأت أو انتهت.";
  return null;
}

/** Attendance rate in % of accepted registrations who checked in (null when nobody was accepted). */
export function attendanceRate(accepted: number, attended: number): number | null {
  if (accepted <= 0) return null;
  return Math.round((Math.min(attended, accepted) / accepted) * 100);
}

export function hasStarted(ev: Pick<EventRow, "starts_at">, now = new Date()): boolean {
  return new Date(ev.starts_at).getTime() <= now.getTime();
}

export function isPast(ev: Pick<EventRow, "starts_at" | "ends_at">, now = new Date()): boolean {
  return new Date(ev.ends_at ?? ev.starts_at).getTime() < now.getTime();
}

/** The 24-hour reminder window: the event starts within the next 24 hours and no reminder was sent yet. */
export function dueForReminder(ev: Pick<EventRow, "starts_at" | "reminder_sent_at">, now = new Date()): boolean {
  if (ev.reminder_sent_at) return false;
  const ms = new Date(ev.starts_at).getTime() - now.getTime();
  return ms > 0 && ms <= 24 * 3600_000;
}

export function placeLabel(ev: Pick<EventRow, "mode" | "location" | "online_url">): string {
  return ev.mode === "online" ? `عن بُعد${ev.online_url ? ` — ${ev.online_url}` : ""}` : (ev.location ?? "يحدد لاحقاً");
}

const icsDate = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const icsText = (s: string) => s.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/([,;])/g, "\\$1");

/** RFC 5545 calendar invite for one event (CRLF line endings, UTC times). */
export function buildIcs(ev: Pick<EventRow, "id" | "title" | "description" | "starts_at" | "ends_at" | "mode" | "location" | "online_url">, url: string, now = new Date()): string {
  const end = ev.ends_at ?? new Date(new Date(ev.starts_at).getTime() + 2 * 3600_000).toISOString();
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Madar//Saudi CX Association//AR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${ev.id}@madar`,
    `DTSTAMP:${icsDate(now.toISOString())}`,
    `DTSTART:${icsDate(ev.starts_at)}`,
    `DTEND:${icsDate(end)}`,
    `SUMMARY:${icsText(ev.title)}`,
    `DESCRIPTION:${icsText(`${ev.description}\n\n${url}`.trim())}`,
    `LOCATION:${icsText(ev.mode === "online" ? (ev.online_url ?? "عن بُعد") : (ev.location ?? ""))}`,
    `URL:${url}`,
    "BEGIN:VALARM",
    "TRIGGER:-PT24H",
    "ACTION:DISPLAY",
    `DESCRIPTION:${icsText(ev.title)}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.join("\r\n") + "\r\n";
}

/** Who qualifies for a certificate: accepted and checked in. */
export function qualifiesForCertificate(r: Pick<RegistrationRow, "status" | "checked_in_at">): boolean {
  return r.status === "accepted" && Boolean(r.checked_in_at);
}

const DATE_OPTS: Intl.DateTimeFormatOptions = {
  timeZone: "Asia/Riyadh",
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
};
const dateFmt = new Intl.DateTimeFormat("ar-SA-u-nu-latn-ca-gregory", DATE_OPTS);
const dateFmtEn = new Intl.DateTimeFormat(intlLocale("en"), DATE_OPTS);
export const formatEventDate = (iso: string, locale: Locale = "ar") => (locale === "en" ? dateFmtEn : dateFmt).format(new Date(iso));
