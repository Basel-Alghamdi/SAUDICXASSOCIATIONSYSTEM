"use client";

import { useActionState, useState } from "react";
import { saveEventAction, type EventFormState } from "./actions";
import { btn, cx } from "@/components/ui";
import { EVENT_KINDS } from "@/features/events/model";

const input = "min-h-12 w-full rounded-2xl border bg-night-950 px-4 text-base focus:border-cyan-300 focus:outline-none";

export type EventFormDefaults = Record<string, string | boolean>;

export function EventForm({ id, defaults }: { id?: string; defaults: EventFormDefaults }) {
  const [state, action, pending] = useActionState<EventFormState, FormData>(saveEventAction, {});
  const err = state.fieldErrors ?? {};
  const v = (k: string) => (state.values?.[k] ?? (typeof defaults[k] === "string" ? (defaults[k] as string) : ""));
  const checked = (k: string) => (state.values ? state.values[k] === "on" : Boolean(defaults[k]));
  const [mode, setMode] = useState(v("mode") || "in_person");

  const field = (name: string, label: string, el: React.ReactNode, hint?: string, group = false) => {
    const body = (
      <>
        {hint && !err[name] && <span className="mt-1 block text-sm text-mist">{hint}</span>}
        {err[name] && <span role="alert" className="mt-1 block text-sm text-coral-400">{err[name]}</span>}
      </>
    );
    return group ? (
      <fieldset>
        <legend className="mb-1.5 block font-semibold">{label}</legend>
        {el}
        {body}
      </fieldset>
    ) : (
      <label className="block">
        <span className="mb-1.5 block font-semibold">{label}</span>
        {el}
        {body}
      </label>
    );
  };
  const cls = (name: string) => cx(input, err[name] ? "border-coral-400" : "border-night-700");

  return (
    <form action={action} className="space-y-5" noValidate>
      {id && <input type="hidden" name="id" value={id} />}
      {field(
        "kind",
        "النوع",
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {Object.entries(EVENT_KINDS).map(([k, label]) => (
            <label key={k} className="flex min-h-12 cursor-pointer items-center justify-center rounded-full border border-night-700 px-3 text-center has-checked:border-brand-500 has-checked:bg-brand-50 has-checked:text-brand-300">
              <input type="radio" name="kind" value={k} defaultChecked={(v("kind") || "event") === k} className="sr-only" />
              {label}
            </label>
          ))}
        </div>,
        undefined,
        true,
      )}
      {field("title", "العنوان", <input name="title" defaultValue={v("title")} className={cls("title")} placeholder="مثال: ورشة قياس رضا العملاء" />)}
      {field("description", "الوصف", <textarea name="description" rows={4} defaultValue={v("description")} className={cx(cls("description"), "py-3")} placeholder="وش بيتعلم الحضور؟ لمن الفعالية؟" />)}
      <div className="grid gap-4 sm:grid-cols-3">
        {field("date", "التاريخ", <input type="date" name="date" defaultValue={v("date")} className={cls("date")} />)}
        {field("time", "الوقت (بتوقيت الرياض)", <input type="time" name="time" defaultValue={v("time")} className={cls("time")} />)}
        {field("duration_hours", "المدة (ساعات)", <input name="duration_hours" inputMode="decimal" defaultValue={v("duration_hours") || "2"} className={cls("duration_hours")} />)}
      </div>
      {field(
        "mode",
        "طريقة الحضور",
        <div className="grid grid-cols-2 gap-2">
          {[["in_person", "حضوري"], ["online", "عن بُعد"]].map(([k, label]) => (
            <label key={k} className="flex min-h-12 cursor-pointer items-center justify-center rounded-full border border-night-700 has-checked:border-brand-500 has-checked:bg-brand-50 has-checked:text-brand-300">
              <input type="radio" name="mode" value={k} checked={mode === k} onChange={() => setMode(k)} className="sr-only" />
              {label}
            </label>
          ))}
        </div>,
        undefined,
        true,
      )}
      {mode === "in_person"
        ? field("location", "المكان", <input name="location" defaultValue={v("location")} className={cls("location")} placeholder="مثال: مركز الملك عبدالله المالي، الرياض" />)
        : field("online_url", "رابط الاجتماع", <input name="online_url" dir="ltr" inputMode="url" defaultValue={v("online_url")} className={cx(cls("online_url"), "text-start")} placeholder="https://" />)}
      <div className="grid gap-4 sm:grid-cols-2">
        {field("capacity", "السعة (عدد المقاعد)", <input name="capacity" inputMode="numeric" defaultValue={v("capacity")} className={cls("capacity")} />, "اتركها فاضية لعدد مفتوح.")}
        {field("cpd_hours", "ساعات التطوير المهني (CPD)", <input name="cpd_hours" inputMode="decimal" defaultValue={v("cpd_hours") || "0"} className={cls("cpd_hours")} />, "تُكتب في شهادة الحضور.")}
      </div>
      {field(
        "audience",
        "مين يقدر يسجّل؟",
        <select name="audience" defaultValue={v("audience") || "public"} className={cls("audience")}>
          <option value="public">مفتوحة للجميع</option>
          <option value="members">للأعضاء فقط</option>
        </select>,
      )}
      <div className="space-y-2 rounded-2xl border border-night-700 p-4">
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" name="registration_open" defaultChecked={checked("registration_open")} className="size-5 accent-indigo-500" />
          <span>التسجيل مفتوح</span>
        </label>
        <label className="flex min-h-11 items-start gap-3">
          <input type="checkbox" name="auto_accept" defaultChecked={checked("auto_accept")} className="mt-1 size-5 accent-indigo-500" />
          <span>
            قبول تلقائي حتى اكتمال السعة
            <span className="block text-sm text-mist">بعد الاكتمال يدخل المسجلون قائمة الانتظار. بدونها تراجع كل تسجيل بنفسك.</span>
          </span>
        </label>
      </div>
      {state.error && <p role="alert" className="rounded-2xl bg-rose-50 p-3 text-rose-800">{state.error}</p>}
      <button className={cx(btn.primary, "w-full text-lg")} disabled={pending}>
        {pending ? "جاري الحفظ…" : id ? "حفظ التعديلات" : "إنشاء الفعالية"}
      </button>
    </form>
  );
}
