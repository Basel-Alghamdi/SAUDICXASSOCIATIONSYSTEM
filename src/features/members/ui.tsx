"use client";

import { cx } from "@/components/ui";
import { useI18n } from "@/lib/i18n/client";
import { REGISTER_STATUS, type RegisterStatus } from "./register";

const TONE: Record<string, string> = {
  green: "bg-emerald-100 text-emerald-900",
  amber: "bg-amber-100 text-amber-900",
  slate: "bg-slate-100 text-slate-700",
  blue: "bg-sky-100 text-sky-900",
};

export function StatusBadge({ status }: { status: RegisterStatus }) {
  const { t } = useI18n();
  const s = REGISTER_STATUS[status];
  return <span className={cx("shrink-0 rounded-full px-2.5 py-0.5 text-sm font-semibold", TONE[s.tone])}>{t(s.label)}</span>;
}

export function DemoBadge() {
  const { t } = useI18n();
  return <span className="rounded-full bg-violet-100 px-2 py-0.5 text-xs font-semibold text-violet-900">{t("بيانات تجريبية")}</span>;
}

/** Same wording as `daysLeftLabel` in ./register, in the page language. */
export function DaysLeft({ days }: { days: number }) {
  const { t } = useI18n();
  if (days < 0) return <>{t("انتهت منذ {n} يوم", { n: -days })}</>;
  if (days === 0) return <>{t("تنتهي اليوم")}</>;
  return <>{t("متبقٍ {n} يوم", { n: days })}</>;
}
