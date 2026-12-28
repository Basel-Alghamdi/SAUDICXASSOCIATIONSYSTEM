"use client";

import { startTransition, useActionState, useEffect, useRef, type FormEvent } from "react";
import { ChevronDown, CircleAlert, CircleCheck, Plus } from "lucide-react";
import { createPlan, type PlanCreateState } from "./actions";
import { Field, btn, cx } from "@/components/ui";
import { useI18n } from "@/lib/i18n/client";

function Toggle({ name, label, defaultChecked }: { name: string; label: string; defaultChecked: boolean }) {
  return (
    <label className="flex h-10 items-center gap-2.5 text-sm">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="size-4 shrink-0 accent-action" />
      <span>{label}</span>
    </label>
  );
}

/** Admin-only form that adds one new membership plan. Fields are kept on error and cleared after a successful save. */
export function NewPlanForm({ nextSort }: { nextSort: number }) {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<PlanCreateState, FormData>(createPlan, {});
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state.ok, state.createdAt]);

  // Submit without React's automatic form reset, so a rejected entry (e.g. a duplicate code) isn't lost.
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    startTransition(() => action(data));
  };

  return (
    <details className="group card px-5">
      <summary className="flex h-14 cursor-pointer list-none items-center justify-between gap-3 text-[15px] font-semibold [&::-webkit-details-marker]:hidden">
        <span className="flex items-center gap-2">
          <Plus aria-hidden className="size-[18px] shrink-0" strokeWidth={1.75} />
          {t("إضافة خطة جديدة")}
        </span>
        <ChevronDown aria-hidden className="size-[18px] shrink-0 text-fg-3 transition group-open:rotate-180" />
      </summary>
      <form ref={formRef} onSubmit={onSubmit} className="pb-5">
        <div className="grid gap-x-4 sm:grid-cols-3">
          <Field label={t("رمز الخطة (بالإنجليزية)")}>
            <input name="code" required maxLength={40} dir="ltr" autoCapitalize="characters" className="input mono uppercase" />
          </Field>
          <Field label={t("الاسم")}>
            <input name="name_ar" required maxLength={100} className="input" />
          </Field>
          <Field label={t("الاسم بالإنجليزية")}>
            <input name="name_en" maxLength={100} dir="ltr" className="input" />
          </Field>
        </div>
        <div className="grid gap-x-4 sm:grid-cols-4">
          <Field label={t("النوع")}>
            <select name="kind" required defaultValue="individual" className="input">
              <option value="individual">{t("أفراد")}</option>
              <option value="organization">{t("منشآت")}</option>
            </select>
          </Field>
          <Field label={t("السعر (ريال) — فارغ = حسب الاتفاق")}>
            <input name="price_sar" inputMode="decimal" className="input num" />
          </Field>
          <Field label={t("المدة (شهر)")}>
            <input name="duration_months" inputMode="numeric" defaultValue={12} className="input num" />
          </Field>
          <Field label={t("الترتيب")}>
            <input name="sort" inputMode="numeric" defaultValue={nextSort} className="input num" />
          </Field>
        </div>
        <Field label={t("المزايا (ميزة في كل سطر)")}>
          <textarea name="benefits" rows={4} className="input" />
        </Field>
        <div className="grid gap-x-4 sm:grid-cols-3">
          <Toggle name="active" label={t("مفعّلة")} defaultChecked />
          <Toggle name="requires_review" label={t("تحتاج مراجعة")} defaultChecked={false} />
          <Toggle name="requires_board_approval" label={t("تحتاج موافقة المجلس")} defaultChecked={false} />
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-4">
          <button type="submit" disabled={pending} aria-busy={pending || undefined} className={btn.primary}>
            {t("إضافة الخطة")}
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
                  {t("تمت إضافة الخطة")}
                </>
              )
            )}
          </p>
        </div>
      </form>
    </details>
  );
}
