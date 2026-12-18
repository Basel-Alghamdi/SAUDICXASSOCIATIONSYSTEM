"use client";

import Link from "next/link";
import { useActionState, useState, type ReactNode } from "react";
import { saveEventAction, type EventFormState } from "./actions";
import { Field, btn, cx } from "@/components/ui";
import { EVENT_KINDS } from "@/features/events/model";
import { useI18n } from "@/lib/i18n/client";

export type EventFormDefaults = Record<string, string | boolean>;

/** One option of a segmented choice (a radio inside): the chosen one gets a white tile, never a bolder weight. */
const segOption =
  "tab cursor-pointer has-checked:bg-surface has-checked:text-fg has-checked:shadow-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-action";

export function EventForm({ id, defaults }: { id?: string; defaults: EventFormDefaults }) {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<EventFormState, FormData>(saveEventAction, {});
  const err = state.fieldErrors ?? {};
  const v = (k: string) => (state.values?.[k] ?? (typeof defaults[k] === "string" ? (defaults[k] as string) : ""));
  const checked = (k: string) => (state.values ? state.values[k] === "on" : Boolean(defaults[k]));
  const [mode, setMode] = useState(v("mode") || "in_person");
  const e = (name: string) => (err[name] ? t(err[name]) : undefined);
  const bad = (name: string) => (err[name] ? true : undefined);

  // Radio groups: a fieldset whose legend is the label, with the same always-there help/error line as Field.
  const group = (name: string, label: string, children: ReactNode) => (
    <fieldset className="flex min-w-0 flex-col gap-1.5">
      <legend className="field__label mb-1.5">{label}</legend>
      {children}
      <span role={err[name] ? "alert" : undefined} className={cx("field__help", !!err[name] && "field__help--error")}>{e(name) ?? "\u00a0"}</span>
    </fieldset>
  );

  return (
    <form action={action} className="flex max-w-[720px] flex-col gap-4" noValidate>
      {id && <input type="hidden" name="id" value={id} />}
      <section className="card flex flex-col gap-3 p-6">
        {group(
          "kind",
          t("النوع"),
          <div className="tabs self-start">
            {Object.entries(EVENT_KINDS).map(([k, label]) => (
              <label key={k} className={segOption}>
                <input type="radio" name="kind" value={k} defaultChecked={(v("kind") || "event") === k} className="sr-only" />
                {t(label)}
              </label>
            ))}
          </div>,
        )}
        <Field label={t("العنوان")} error={e("title")}>
          <input name="title" defaultValue={v("title")} aria-invalid={bad("title")} className="input" placeholder={t("مثال: ورشة قياس رضا العملاء")} />
        </Field>
        <Field label={t("الوصف")} error={e("description")}>
          <textarea name="description" rows={4} defaultValue={v("description")} aria-invalid={bad("description")} className="input" placeholder={t("وش بيتعلم الحضور؟ لمن الفعالية؟")} />
        </Field>
        <div className="grid gap-x-4 sm:grid-cols-3">
          <Field label={t("التاريخ")} error={e("date")}>
            <input type="date" name="date" defaultValue={v("date")} aria-invalid={bad("date")} className="input" />
          </Field>
          <Field label={t("الوقت (بتوقيت الرياض)")} error={e("time")}>
            <input type="time" name="time" defaultValue={v("time")} aria-invalid={bad("time")} className="input" />
          </Field>
          <Field label={t("المدة (ساعات)")} error={e("duration_hours")}>
            <input name="duration_hours" inputMode="decimal" defaultValue={v("duration_hours") || "2"} aria-invalid={bad("duration_hours")} className="input num" />
          </Field>
        </div>
        {group(
          "mode",
          t("طريقة الحضور"),
          <div className="tabs self-start">
            {[["in_person", t("حضوري")], ["online", t("عن بُعد")]].map(([k, label]) => (
              <label key={k} className={segOption}>
                <input type="radio" name="mode" value={k} checked={mode === k} onChange={() => setMode(k)} className="sr-only" />
                {label}
              </label>
            ))}
          </div>,
        )}
        {mode === "in_person" ? (
          <Field label={t("المكان")} error={e("location")}>
            <input name="location" defaultValue={v("location")} aria-invalid={bad("location")} className="input" placeholder={t("مثال: مركز الملك عبدالله المالي، الرياض")} />
          </Field>
        ) : (
          <Field label={t("رابط الاجتماع")} error={e("online_url")}>
            <input name="online_url" dir="ltr" inputMode="url" defaultValue={v("online_url")} aria-invalid={bad("online_url")} className="input text-start [.field:dir(rtl)_&]:text-right" placeholder="https://" />
          </Field>
        )}
        <div className="grid gap-x-4 sm:grid-cols-2">
          <Field label={t("السعة (عدد المقاعد)")} help={t("اتركها فاضية لعدد مفتوح.")} error={e("capacity")}>
            <input name="capacity" inputMode="numeric" defaultValue={v("capacity")} aria-invalid={bad("capacity")} className="input num" />
          </Field>
          <Field label={t("ساعات التطوير المهني (CPD)")} help={t("تُكتب في شهادة الحضور.")} error={e("cpd_hours")}>
            <input name="cpd_hours" inputMode="decimal" defaultValue={v("cpd_hours") || "0"} aria-invalid={bad("cpd_hours")} className="input num" />
          </Field>
        </div>
        <Field label={t("مين يقدر يسجّل؟")} error={e("audience")}>
          <select name="audience" defaultValue={v("audience") || "public"} aria-invalid={bad("audience")} className="input">
            <option value="public">{t("مفتوحة للجميع")}</option>
            <option value="members">{t("للأعضاء فقط")}</option>
          </select>
        </Field>
        <div className="flex flex-col gap-4 rounded-lg border border-line bg-subtle p-4">
          <label className="flex items-center gap-3">
            <input type="checkbox" name="registration_open" defaultChecked={checked("registration_open")} className="size-4 shrink-0 accent-action" />
            <span className="text-sm font-medium">{t("التسجيل مفتوح")}</span>
          </label>
          <label className="flex items-start gap-3">
            <input type="checkbox" name="auto_accept" defaultChecked={checked("auto_accept")} className="mt-1 size-4 shrink-0 accent-action" />
            <span className="text-sm font-medium">
              {t("قبول تلقائي حتى اكتمال السعة")}
              <span className="block text-sm font-normal text-fg-3">{t("بعد الاكتمال يدخل المسجلون قائمة الانتظار. بدونها تراجع كل تسجيل بنفسك.")}</span>
            </span>
          </label>
        </div>
      </section>

      {/* The one primary action, in a bar that stays at the bottom of the screen (above the phone menu). */}
      <div className="form-footer max-lg:bottom-[calc(4rem_+_env(safe-area-inset-bottom))]">
        <div className="flex gap-2">
          <button type="submit" className={btn.primary} disabled={pending} aria-busy={pending || undefined}>
            {id ? t("حفظ التعديلات") : t("إنشاء الفعالية")}
          </button>
          <Link href={id ? `/app/events/${id}` : "/app/events"} className={btn.secondary}>{t("إلغاء")}</Link>
        </div>
        {state.error && <p role="alert" className="text-[13px] leading-5 text-danger-fg">{t(state.error)}</p>}
      </div>
    </form>
  );
}
