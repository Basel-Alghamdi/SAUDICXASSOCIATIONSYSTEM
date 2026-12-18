// Campaigns & notifications: pure rules (no I/O; unit-tested).
import { z } from "zod";

export const SEGMENT_TYPES = {
  all_active: "كل الأعضاء الفاعلين",
  expiring: "عضويات تنتهي قريباً (60 يوم)",
  event_attendees: "حضور فعالية محددة",
  high_risk: "أعضاء باحتمال مغادرة مرتفع",
  plan: "حسب نوع العضوية",
  non_actors: "اللي ما تفاعلوا مع حملة سابقة",
} as const;
export type SegmentType = keyof typeof SEGMENT_TYPES;
export type Segment = { type: SegmentType; event_id?: string; plan_code?: string; campaign_id?: string };

export const CAMPAIGN_STATUS = {
  draft: "مسودة",
  scheduled: "مجدولة",
  sending: "قيد الإرسال",
  sent: "أُرسلت",
  cancelled: "ملغاة",
} as const;
export type CampaignStatus = keyof typeof CAMPAIGN_STATUS;

export const RECIPIENT_STATUS = {
  queued: "بالانتظار",
  sent: "أُرسل",
  demo: "تجريبي (لم يُرسل)",
  failed: "فشل",
  deferred: "مؤجّل (حد الإرسال اليومي)",
} as const;
export type RecipientStatus = keyof typeof RECIPIENT_STATUS;

const uuid = z.string().regex(/^[0-9a-f-]{36}$/i);

export const SegmentSchema = z
  .object({
    type: z.enum(Object.keys(SEGMENT_TYPES) as [SegmentType, ...SegmentType[]]),
    event_id: uuid.optional(),
    plan_code: z.string().regex(/^[A-Z_]{2,30}$/).optional(),
    campaign_id: uuid.optional(),
  })
  .superRefine((s, ctx) => {
    if (s.type === "event_attendees" && !s.event_id) ctx.addIssue({ code: "custom", path: ["event_id"], message: "اختر الفعالية" });
    if (s.type === "plan" && !s.plan_code) ctx.addIssue({ code: "custom", path: ["plan_code"], message: "اختر نوع العضوية" });
    if (s.type === "non_actors" && !s.campaign_id) ctx.addIssue({ code: "custom", path: ["campaign_id"], message: "حدد الحملة الأصلية" });
  });

export const CampaignSchema = z
  .object({
    subject: z.string().trim().min(3, "العنوان قصير").max(200),
    body: z.string().trim().min(5, "اكتب نص الرسالة").max(20000),
    cta_label: z.string().trim().max(60).optional().transform((v) => (v ? v : null)),
    cta_url: z.string().trim().max(500).optional().transform((v) => (v ? v : null)),
    segment: SegmentSchema,
  })
  .superRefine((c, ctx) => {
    if (c.cta_url && !/^https?:\/\//.test(c.cta_url)) ctx.addIssue({ code: "custom", path: ["cta_url"], message: "الرابط يبدأ بـ https://" });
    if (c.cta_url && !c.cta_label) ctx.addIssue({ code: "custom", path: ["cta_label"], message: "اكتب نص الزر" });
  });
export type CampaignInput = z.infer<typeof CampaignSchema>;

export type Recipient = { email: string; name: string | null; member_id: string | null };

/** One row per address (case-insensitive), keeping the first; drops empty/invalid addresses. */
export function dedupeRecipients(list: Recipient[]): Recipient[] {
  const seen = new Set<string>();
  const out: Recipient[] = [];
  for (const r of list) {
    const e = (r.email ?? "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) || seen.has(e)) continue;
    seen.add(e);
    out.push({ ...r, email: e });
  }
  return out;
}

/**
 * Splits queued recipients for one sending pass:
 * - demo addresses are never sent (status «demo»),
 * - real addresses are sent up to the remaining daily allowance, the rest are deferred to the next day.
 */
export function planBatch<T extends { email: string }>(queued: T[], remainingToday: number, isDemo: (email: string) => boolean) {
  const demo: T[] = [];
  const send: T[] = [];
  const defer: T[] = [];
  let left = Math.max(0, remainingToday);
  for (const r of queued) {
    if (isDemo(r.email)) demo.push(r);
    else if (left > 0) {
      send.push(r);
      left--;
    } else defer.push(r);
  }
  return { demo, send, defer };
}

/** Campaign allowance today: the provider's daily limit minus what was already sent, keeping headroom for transactional emails. */
export function remainingAllowance(dailyLimit: number, sentToday: number, headroom = 20): number {
  return Math.max(0, dailyLimit - headroom - sentToday);
}

export type CampaignStats = { recipients: number; sent: number; demo: number; failed: number; deferred: number; queued: number; clicked: number };
export function statsOf(rows: { status: RecipientStatus; clicked_at: string | null }[]): CampaignStats {
  const s: CampaignStats = { recipients: rows.length, sent: 0, demo: 0, failed: 0, deferred: 0, queued: 0, clicked: 0 };
  for (const r of rows) {
    s[r.status]++;
    if (r.clicked_at) s.clicked++;
  }
  return s;
}

/** The confirmation must match the current audience size, so nobody sends to an audience they did not see. */
export function confirmationMatches(expected: number, confirmed: number): boolean {
  return Number.isInteger(confirmed) && confirmed === expected && expected > 0;
}
