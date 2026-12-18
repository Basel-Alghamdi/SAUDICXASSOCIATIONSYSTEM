import type { TicketSize, TicketStatus } from "./state";

// Users only ever see these labels. There is deliberately NO failure label: anything that goes
// wrong after approval shows as «جاري التنفيذ» while the tech team is alerted.
export type UserLabelKey = "clarify" | "pending" | "in_progress" | "done" | "rejected";

export type UserLabel = {
  key: UserLabelKey;
  label: string;
  /** Friendly one-liner shown under the label. */
  message: string;
  tone: "amber" | "blue" | "green" | "slate" | "rose";
};

const LABELS: Record<UserLabelKey, UserLabel> = {
  clarify: {
    key: "clarify",
    label: "نحتاج توضيح بسيط منك",
    message: "عندنا سؤال واحد بسيط عن طلبك، جاوب عليه وبنكمل.",
    tone: "amber",
  },
  pending: {
    key: "pending",
    label: "بانتظار الاعتماد",
    message: "تم استلام طلبك، بانتظار الاعتماد.",
    tone: "amber",
  },
  in_progress: {
    key: "in_progress",
    label: "جاري التنفيذ",
    message: "شكراً، تم قبول طلبك وجاري التنفيذ. سيتم إشعارك عند الانتهاء.",
    tone: "blue",
  },
  done: {
    key: "done",
    label: "تم الانتهاء",
    message: "تم الانتهاء — حدّث الصفحة لترى التحديث.",
    tone: "green",
  },
  rejected: {
    key: "rejected",
    label: "لم يُعتمد",
    message: "لم يتم اعتماد هذا الطلب.",
    tone: "slate",
  },
};

const STATUS_TO_LABEL: Record<TicketStatus, UserLabelKey> = {
  submitted: "pending",
  needs_clarification: "clarify",
  awaiting_approval: "pending",
  approved: "in_progress",
  applying_settings: "in_progress",
  queued: "in_progress",
  building: "in_progress",
  replanning: "in_progress",
  pr_open: "in_progress",
  merging: "in_progress",
  deploying: "in_progress",
  done: "done",
  rejected: "rejected",
  closed: "rejected",
  // Internal trouble is never shown as a failure; the tech team is alerted instead.
  failed: "in_progress",
  rolling_back: "in_progress",
  rolled_back: "in_progress",
};

/** Internal statuses that mean "the tech team is on it" (admins see this under «خيارات متقدمة»). */
export const TROUBLE_STATUSES: readonly TicketStatus[] = ["failed", "rolling_back", "rolled_back"];

export function userLabel(status: TicketStatus): UserLabel {
  return LABELS[STATUS_TO_LABEL[status]];
}

export function statusesForLabel(key: UserLabelKey): TicketStatus[] {
  return (Object.keys(STATUS_TO_LABEL) as TicketStatus[]).filter((s) => STATUS_TO_LABEL[s] === key);
}

export const SIZE_LABELS: Record<TicketSize, string> = {
  settings: "تغيير إعدادات — يُطبّق فوراً",
  small: "تغيير بسيط",
  sensitive: "تغيير حساس — يحتاج مراجعة فنية",
};

/** Admin progress line: «اعتُمد ← جاري التنفيذ ← تم». Returns how many steps are complete (0–3). */
export function progressStep(status: TicketStatus): number {
  if (status === "done") return 3;
  if (STATUS_TO_LABEL[status] === "in_progress") return status === "approved" ? 1 : 2;
  return 0;
}
