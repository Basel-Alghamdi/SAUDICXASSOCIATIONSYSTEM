// Pure helpers for «مدار» actions (unit-tested).

/** Groups «مدار» can email (a campaign). Same audiences as «الحملات والإشعارات». */
export const AUDIENCES = {
  all_active: "كل الأعضاء الفاعلين",
  expiring: "العضويات اللي تنتهي خلال 60 يوم",
  high_risk: "الأعضاء باحتمال مغادرة مرتفع",
  plan: "أعضاء نوع عضوية محدد",
  event_attendees: "حضور فعالية محددة",
} as const;
export type Audience = keyof typeof AUDIENCES;
export const isAudience = (a: unknown): a is Audience => typeof a === "string" && Object.hasOwn(AUDIENCES, a);

export const EMAIL_RE = /^[^\s@,;<>]+@[^\s@,;<>]+\.[a-z]{2,}$/i;

export const ACTIONS = ["email", "campaign", "announcement", "application"] as const;
export type Action = (typeof ACTIONS)[number];
export const isAction = (a: unknown): a is Action => typeof a === "string" && (ACTIONS as readonly string[]).includes(a);

/** Announcement tone from free text; defaults to info. */
export function toneOf(t: unknown): "info" | "success" | "warning" {
  return t === "success" || t === "warning" ? t : "info";
}

/** Days an announcement stays up: 1–60, or null for «until turned off». */
export function daysOf(d: unknown): number | null {
  const n = Math.round(Number(d));
  return Number.isFinite(n) && n >= 1 ? Math.min(n, 60) : null;
}

/** Why «مدار» can't approve this one by itself (it needs the application page), or null. */
export function approvalBlocker(app: { negotiated: boolean; rawStatus: string }): string | null {
  if (app.negotiated && app.rawStatus !== "awaiting_board") return "هذه العضوية سعرها بالاتفاق: القبول يحتاج إدخال المبلغ المتفق عليه من صفحة الطلب. افتح «طلبات العضوية».";
  return null;
}
