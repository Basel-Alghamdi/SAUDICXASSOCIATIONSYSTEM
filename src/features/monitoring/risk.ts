// «مراقبة الأعضاء» (Engine 04): transparent, rule-based leave-risk. Pure; unit-tested.
// Six factors with fixed maximum weights (sum 100). Each factor explains itself in Arabic.

export const WEIGHTS = {
  expiry: 25, // days to expiry
  attendance: 20, // events attended in the last 12 months
  activity: 20, // days since last activity
  engagement: 15, // registrations / campaign clicks in the last 6 months
  payment: 10, // failed payments, ignored renewal reminders
  profile: 10, // missing profile fields
} as const;
export type Factor = keyof typeof WEIGHTS;

export const FACTOR_LABELS: Record<Factor, string> = {
  expiry: "قرب انتهاء العضوية",
  attendance: "الحضور",
  activity: "آخر نشاط",
  engagement: "التفاعل مع الإيميلات والدعوات",
  payment: "سجل الدفع",
  profile: "اكتمال الملف",
};

/** Same thresholds as the landing page: 70%+ high (instant alert), 40–69% medium (weekly list), <40% low. */
export type Level = "high" | "medium" | "low";
export const LEVELS: Record<Level, { label: string; action: string; tone: "coral" | "cream" | "mint" }> = {
  high: { label: "مرتفع", action: "تنبيه فوري للمسؤولين بالإيميل", tone: "coral" },
  medium: { label: "متوسط", action: "قائمة المتابعة الأسبوعية", tone: "cream" },
  low: { label: "منخفض", action: "ما فيه إجراء", tone: "mint" },
};
export const levelOf = (score: number): Level => (score >= 70 ? "high" : score >= 40 ? "medium" : "low");

export type RiskInput = {
  daysToExpiry: number | null; // negative = already expired
  eventsAttended12m: number;
  registrations6m: number;
  campaignClicks6m: number;
  daysSinceActivity: number | null; // null = never
  failedPayments: number;
  remindersIgnored: number; // renewal reminders sent this term without a renewal
  profileMissing: number; // count of missing fields
  profileFields: number; // total fields checked
};

export type FactorScore = { factor: Factor; points: number; max: number; reason: string | null };
export type Risk = { score: number; level: Level; factors: FactorScore[]; reasons: string[]; step: StepKind };
export type StepKind = "renewal_call" | "invite_event" | "personal_email" | "complete_profile" | "none";

export function scoreRisk(i: RiskInput): Risk {
  const f: FactorScore[] = [];
  const add = (factor: Factor, points: number, reason: string | null) => f.push({ factor, points: Math.min(points, WEIGHTS[factor]), max: WEIGHTS[factor], reason: points > 0 ? reason : null });

  // 1) Days to expiry
  const d = i.daysToExpiry;
  if (d === null) add("expiry", 0, null);
  else if (d < 0) add("expiry", 25, `العضوية منتهية منذ ${-d} يوم`);
  else if (d <= 30) add("expiry", 25, `العضوية تنتهي بعد ${d} يوم`);
  else if (d <= 60) add("expiry", 15, `العضوية تنتهي بعد ${d} يوم`);
  else if (d <= 90) add("expiry", 8, `العضوية تنتهي خلال 3 أشهر`);
  else add("expiry", 0, null);

  // 2) Attendance
  if (i.eventsAttended12m === 0) add("attendance", 20, "ما حضر أي فعالية خلال 12 شهر");
  else if (i.eventsAttended12m === 1) add("attendance", 8, "حضر فعالية واحدة فقط خلال السنة");
  else add("attendance", 0, null);

  // 3) Time since last activity
  const a = i.daysSinceActivity;
  if (a === null || a > 180) add("activity", 20, a === null ? "ما له أي نشاط مسجّل" : `آخر نشاط قبل ${a} يوم`);
  else if (a > 90) add("activity", 12, `آخر نشاط قبل ${a} يوم`);
  else if (a > 45) add("activity", 5, `آخر نشاط قبل ${a} يوم`);
  else add("activity", 0, null);

  // 4) Engagement with emails/invitations
  const eng = i.registrations6m + i.campaignClicks6m;
  if (eng === 0) add("engagement", 15, "ما تفاعل مع الدعوات والإيميلات آخر 6 أشهر");
  else if (eng === 1) add("engagement", 6, "تفاعل قليل مع الدعوات والإيميلات");
  else add("engagement", 0, null);

  // 5) Payment history
  if (i.failedPayments > 0) add("payment", 10, "عنده محاولة دفع فاشلة");
  else if (i.remindersIgnored >= 2) add("payment", 10, `تجاهل ${i.remindersIgnored} تذكيرات تجديد`);
  else if (i.remindersIgnored === 1) add("payment", 5, "وصله تذكير تجديد وما جدّد للحين");
  else add("payment", 0, null);

  // 6) Profile completeness
  const missingShare = i.profileFields > 0 ? i.profileMissing / i.profileFields : 0;
  add("profile", Math.round(missingShare * 10), `الملف ناقص (${i.profileMissing} من ${i.profileFields} حقول)`);

  const score = Math.min(100, f.reduce((s, x) => s + x.points, 0));
  const level = levelOf(score);
  const reasons = [...f].filter((x) => x.points > 0).sort((x, y) => y.points - x.points).map((x) => x.reason!) ;
  return { score, level, factors: f, reasons: reasons.slice(0, 3), step: suggestStep(i, level) };
}

/** «الخطوة المقترحة»: the single next action that addresses the biggest gap. */
export function suggestStep(i: RiskInput, level: Level): StepKind {
  if (level === "low") return "none";
  if (i.daysToExpiry !== null && i.daysToExpiry <= 60) return "renewal_call";
  if (i.eventsAttended12m === 0 || i.registrations6m === 0) return "invite_event";
  if (i.profileFields > 0 && i.profileMissing / i.profileFields >= 0.5) return "complete_profile";
  return "personal_email";
}

export const STEP_LABELS: Record<StepKind, string> = {
  renewal_call: "تواصل شخصي للتجديد قبل الانتهاء",
  invite_event: "ادعه لأقرب فعالية تناسبه",
  personal_email: "أرسل له إيميل شخصي تسأل عن احتياجه",
  complete_profile: "اطلب منه يكمّل بيانات ملفه",
  none: "ما فيه إجراء الآن",
};

/** Members whose level became high since the last run (for the instant alert). */
export function newlyHigh(prev: Map<string, Level>, next: { id: string; level: Level }[]): string[] {
  return next.filter((n) => n.level === "high" && prev.get(n.id) !== "high").map((n) => n.id);
}
