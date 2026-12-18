"use client";

import { useActionState } from "react";
import { CircleAlert, CircleCheck } from "lucide-react";
import { savePlan, type PlanSaveState } from "./actions";
import { Badge, Field, btn, cx } from "@/components/ui";
import { useI18n } from "@/lib/i18n/client";

export type PlanRow = {
  id: string;
  code: string;
  name_ar: string;
  name_en: string;
  kind: "individual" | "organization";
  price_sar: number | null;
  duration_months: number;
  benefits: string[];
  active: boolean;
  requires_review: boolean;
  requires_board_approval: boolean;
};

function Toggle({ name, label, defaultChecked }: { name: string; label: string; defaultChecked: boolean }) {
  return (
    <label className="flex h-10 items-center gap-2.5 text-sm">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="size-4 shrink-0 accent-action" />
      <span>{label}</span>
    </label>
  );
}

/** One plan = one form card (design v2). Several plans share the page, so each saves with a secondary button. */
export function PlanEditor({ plan }: { plan: PlanRow }) {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<PlanSaveState, FormData>(savePlan, {});
  return (
    <form action={action} className="card card__body">
      <input type="hidden" name="id" value={plan.id} />
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="card__title">{plan.name_ar}</h2>
          <p className="text-[13px] leading-5 text-fg-3">
            <span className="mono">{plan.code}</span> · {plan.kind === "organization" ? t("منشآت") : t("أفراد")}
          </p>
        </div>
        {!plan.active && <Badge tone="neutral" className="shrink-0">{t("موقوفة")}</Badge>}
      </div>
      <div className="grid gap-x-4 sm:grid-cols-3">
        <Field label={t("الاسم")}>
          <input name="name_ar" defaultValue={plan.name_ar} required className="input" />
        </Field>
        <Field label={t("السعر (ريال) — فارغ = حسب الاتفاق")}>
          <input name="price_sar" inputMode="decimal" defaultValue={plan.price_sar ?? ""} className="input num" />
        </Field>
        <Field label={t("المدة (شهر)")}>
          <input name="duration_months" inputMode="numeric" defaultValue={plan.duration_months} className="input num" />
        </Field>
      </div>
      <Field label={t("المزايا (ميزة في كل سطر)")}>
        <textarea name="benefits" rows={4} defaultValue={plan.benefits.join("\n")} className="input" />
      </Field>
      <div className="grid gap-x-4 sm:grid-cols-3">
        <Toggle name="active" label={t("مفعّلة")} defaultChecked={plan.active} />
        <Toggle name="requires_review" label={t("تحتاج مراجعة")} defaultChecked={plan.requires_review} />
        <Toggle name="requires_board_approval" label={t("تحتاج موافقة المجلس")} defaultChecked={plan.requires_board_approval} />
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-4">
        <button type="submit" disabled={pending} aria-busy={pending || undefined} className={btn.secondary}>
          {t("حفظ")}
        </button>
        <p
          role={state.error ? "alert" : "status"}
          className={cx("flex min-h-5 items-center gap-1.5 text-[13px] leading-5", state.error ? "text-danger-fg" : "text-success-fg")}
        >
          {state.error ? (
            <>
              <CircleAlert aria-hidden className="size-4 shrink-0" strokeWidth={1.75} />
              {t(state.error)}
            </>
          ) : (
            state.ok && (
              <>
                <CircleCheck aria-hidden className="size-4 shrink-0" strokeWidth={1.75} />
                {t("تم الحفظ")}
              </>
            )
          )}
        </p>
      </div>
    </form>
  );
}
