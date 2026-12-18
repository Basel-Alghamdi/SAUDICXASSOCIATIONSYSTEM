// What «مدار» (the assistant) can read, and who may read it. Pure: no I/O (unit-tested).
// The data itself is loaded in lookupData.ts after these checks, inside the user's session.
import type { Role } from "@/lib/auth";

export const TOPICS = {
  overview: "ملخص الأرقام (الأعضاء، الإيرادات، الفعاليات، الشهادات، الطلبات)",
  members: "البحث في سجل الأعضاء أو عدّهم حسب الحالة",
  team: "فريق الجمعية: المسؤولون ومجلس الإدارة والمالية والمتطوعون",
  applications: "طلبات العضوية المنتظرة",
  risk: "الأعضاء الأكثر احتمالاً للمغادرة وأسباب ذلك",
  events: "الفعاليات القادمة والأخيرة",
  campaigns: "الحملات البريدية الأخيرة ونتائجها",
  plans: "خطط العضوية وأسعارها",
  activity: "آخر الإجراءات في سجل الإجراءات",
} as const;

export type Topic = keyof typeof TOPICS;
export const isTopic = (t: string | null | undefined): t is Topic => !!t && Object.hasOwn(TOPICS, t);

const MEMBERS: Role[] = ["admin", "finance", "board"];
const ACCESS: Record<Topic, Role[] | "all"> = {
  overview: MEMBERS,
  members: MEMBERS,
  team: "all",
  applications: MEMBERS,
  risk: MEMBERS,
  events: "all",
  campaigns: ["admin"],
  plans: "all",
  activity: ["admin"],
};

export function topicAllowed(role: Role, topic: Topic): boolean {
  const a = ACCESS[topic];
  return a === "all" || a.includes(role);
}

/** Pages the assistant may open for the user (key → path + Arabic name). */
export const PAGES = {
  home: ["/app", "الرئيسية"],
  dashboard: ["/app/dashboard", "لوحة البيانات"],
  members: ["/app/members", "الأعضاء"],
  monitoring: ["/app/monitoring", "مراقبة الأعضاء"],
  events: ["/app/events", "الفعاليات"],
  new_event: ["/app/events/new", "فعالية جديدة"],
  applications: ["/app/applications", "طلبات العضوية"],
  tickets: ["/app/tickets", "طلبات التطوير"],
  my_requests: ["/app/tickets/mine", "طلباتي"],
  new_request: ["/app/tickets/new", "طلب تطوير جديد"],
  campaigns: ["/app/campaigns", "الحملات والإشعارات"],
  new_campaign: ["/app/campaigns/new", "حملة جديدة"],
  plans: ["/app/settings/plans", "العضويات والخطط"],
  certificate: ["/app/settings/certificate", "قالب الشهادة"],
  member_card: ["/app/settings/certificate/member-card", "قالب المنتسب"],
  audit: ["/app/audit", "سجل الإجراءات"],
} as const satisfies Record<string, readonly [string, string]>;

export type PageKey = keyof typeof PAGES;
export const isPageKey = (k: unknown): k is PageKey => typeof k === "string" && Object.hasOwn(PAGES, k);

/** Short Arabic list for the agent: at most `max` lines, then «و N غيرهم». */
export function listText(lines: string[], max = 10, empty = "ما فيه نتائج."): string {
  if (!lines.length) return empty;
  const shown = lines.slice(0, max);
  const rest = lines.length - shown.length;
  return shown.join("\n") + (rest > 0 ? `\nو${rest} غيرهم.` : "");
}

export const sar = (v: number) => `${Math.round(v).toLocaleString("en-US")} ريال`;
