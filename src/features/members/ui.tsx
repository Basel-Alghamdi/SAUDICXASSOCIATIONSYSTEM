"use client";

import { Badge, type Tone } from "@/components/ui";
import { useI18n } from "@/lib/i18n/client";
import { REGISTER_STATUS, type RegisterStatus } from "./register";

// Design v2: soft tint + dot + word. An ended membership reads as danger, like the design.
const TONE: Record<RegisterStatus, Tone> = { active: "success", expiring: "warning", expired: "danger", pending: "info" };

export function StatusBadge({ status }: { status: RegisterStatus }) {
  const { t } = useI18n();
  return (
    <Badge tone={TONE[status]} className="shrink-0">
      {t(REGISTER_STATUS[status].label)}
    </Badge>
  );
}

export function DemoBadge() {
  const { t } = useI18n();
  return (
    <Badge tone="neutral" tag>
      {t("بيانات تجريبية")}
    </Badge>
  );
}

/**
 * Same wording as `daysLeftLabel` in ./register, in the page language.
 * `compact` is for a column already titled «المتبقي»: «364 يوم», «منذ 37 يوم», «اليوم».
 */
export function DaysLeft({ days, compact }: { days: number; compact?: boolean }) {
  const { t } = useI18n();
  if (compact) {
    if (days < 0) return <>{t("منذ {n} يوم", { n: -days })}</>;
    if (days === 0) return <>{t("اليوم")}</>;
    return <>{t("{n} يوم", { n: days })}</>;
  }
  if (days < 0) return <>{t("انتهت منذ {n} يوم", { n: -days })}</>;
  if (days === 0) return <>{t("تنتهي اليوم")}</>;
  return <>{t("متبقٍ {n} يوم", { n: days })}</>;
}
