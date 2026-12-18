"use client";

import { useActionState } from "react";
import { savePlan, type PlanSaveState } from "./actions";
import { btn } from "@/components/ui";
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

const input = "min-h-12 w-full rounded-xl border border-slate-300 px-3 text-base focus:border-brand-600 focus:outline-none";

function Toggle({ name, label, defaultChecked }: { name: string; label: string; defaultChecked: boolean }) {
  return (
    <label className="flex min-h-11 items-center gap-3">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="size-5 accent-brand-700" />
      <span>{label}</span>
    </label>
  );
}

export function PlanEditor({ plan }: { plan: PlanRow }) {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<PlanSaveState, FormData>(savePlan, {});
  return (
    <form action={action} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <input type="hidden" name="id" value={plan.id} />
      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold">{plan.name_ar}</h2>
          <p className="text-sm text-slate-500">
            <span className="ltr">{plan.code}</span> · {plan.kind === "organization" ? t("منشآت") : t("أفراد")}
          </p>
        </div>
        {!plan.active && <span className="rounded-full bg-slate-100 px-3 py-1 text-sm text-slate-600">{t("موقوفة")}</span>}
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="block">
          <span className="mb-1 block text-sm font-medium">{t("الاسم")}</span>
          <input name="name_ar" defaultValue={plan.name_ar} required className={input} />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">{t("السعر (ريال) — فارغ = حسب الاتفاق")}</span>
          <input name="price_sar" inputMode="decimal" defaultValue={plan.price_sar ?? ""} className={input} />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">{t("المدة (شهر)")}</span>
          <input name="duration_months" inputMode="numeric" defaultValue={plan.duration_months} className={input} />
        </label>
      </div>
      <label className="mt-4 block">
        <span className="mb-1 block text-sm font-medium">{t("المزايا (ميزة في كل سطر)")}</span>
        <textarea name="benefits" rows={4} defaultValue={plan.benefits.join("\n")} className={`${input} py-2`} />
      </label>
      <div className="mt-3 grid gap-x-4 sm:grid-cols-3">
        <Toggle name="active" label={t("مفعّلة")} defaultChecked={plan.active} />
        <Toggle name="requires_review" label={t("تحتاج مراجعة")} defaultChecked={plan.requires_review} />
        <Toggle name="requires_board_approval" label={t("تحتاج موافقة المجلس")} defaultChecked={plan.requires_board_approval} />
      </div>
      <div className="mt-4 flex items-center gap-3">
        <button type="submit" disabled={pending} className={btn.primary}>{pending ? t("جاري الحفظ…") : t("حفظ")}</button>
        {state.ok && <span role="status" className="text-emerald-700">{t("تم الحفظ ✓")}</span>}
        {state.error && <span role="alert" className="text-rose-700">{t(state.error)}</span>}
      </div>
    </form>
  );
}
