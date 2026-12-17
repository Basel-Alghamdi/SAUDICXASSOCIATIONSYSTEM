import type { TicketSize, TicketStatus } from "./state";

// Users only ever see these five labels.
export type UserLabelKey = "pending" | "in_progress" | "done" | "rejected" | "problem";

export type UserLabel = {
  key: UserLabelKey;
  label: string;
  /** Friendly one-liner shown under the label. */
  message: string;
  tone: "amber" | "blue" | "green" | "slate" | "rose";
};

const LABELS: Record<UserLabelKey, UserLabel> = {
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
  problem: {
    key: "problem",
    label: "نعمل على حلّ مشكلة في التنفيذ",
    message: "واجهنا مشكلة أثناء التنفيذ، والفريق التقني يعمل عليها. لا تحتاج تسوي شيء.",
    tone: "rose",
  },
};

const STATUS_TO_LABEL: Record<TicketStatus, UserLabelKey> = {
  submitted: "pending",
  awaiting_approval: "pending",
  approved: "in_progress",
  applying_settings: "in_progress",
  queued: "in_progress",
  building: "in_progress",
  pr_open: "in_progress",
  merging: "in_progress",
  deploying: "in_progress",
  done: "done",
  rejected: "rejected",
  failed: "problem",
  rolling_back: "problem",
  rolled_back: "problem",
};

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
  if (STATUS_TO_LABEL[status] === "problem") return 2;
  return 0;
}
