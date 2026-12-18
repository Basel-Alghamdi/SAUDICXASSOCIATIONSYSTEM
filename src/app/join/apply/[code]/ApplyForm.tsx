"use client";

import { useActionState } from "react";
import { applyAction, type ApplyState } from "../../actions";
import { btn } from "@/components/ui";

type Field = { name: string; label: string; type?: string; options?: readonly string[]; optional?: boolean; dir?: "ltr"; textarea?: boolean; placeholder?: string; inputMode?: "email" | "tel" | "numeric" };

const input = "min-h-12 w-full rounded-xl border bg-white px-4 text-base focus:border-brand-600 focus:outline-none";

export function ApplyForm({ planCode, fields, newsletter = false }: { planCode: string; fields: Field[]; newsletter?: boolean }) {
  const [state, action, pending] = useActionState<ApplyState, FormData>(applyAction, {});
  const err = state.fieldErrors ?? {};
  const v = state.values ?? {};
  return (
    <form action={action} className="space-y-4" noValidate>
      <input type="hidden" name="plan_code" value={planCode} />
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      {fields.map((f) => (
        <label key={f.name} className="block">
          <span className="mb-1.5 block font-medium">
            {f.label} {f.optional && <span className="text-sm font-normal text-slate-500">(اختياري)</span>}
          </span>
          {f.options ? (
            <select name={f.name} defaultValue={v[f.name] ?? ""} className={`${input} ${err[f.name] ? "border-rose-400" : "border-slate-300"}`}>
              <option value="" disabled>اختر</option>
              {f.options.map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
          ) : f.textarea ? (
            <textarea name={f.name} defaultValue={v[f.name] ?? ""} rows={3} placeholder={f.placeholder} className={`${input} py-3 ${err[f.name] ? "border-rose-400" : "border-slate-300"}`} />
          ) : (
            <input
              name={f.name}
              type={f.type ?? "text"}
              inputMode={f.inputMode}
              dir={f.dir}
              defaultValue={v[f.name] ?? ""}
              placeholder={f.placeholder}
              className={`${input} ${f.dir === "ltr" ? "text-start" : ""} ${err[f.name] ? "border-rose-400" : "border-slate-300"}`}
            />
          )}
          {err[f.name] && <span role="alert" className="mt-1 block text-sm text-rose-700">{err[f.name]}</span>}
        </label>
      ))}
      <label className="flex min-h-11 items-start gap-3">
        <input type="checkbox" name="agree" defaultChecked={v.agree === "on"} className="mt-1 size-5 accent-brand-700" />
        <span>أوافق على الشروط والأحكام وسياسة الخصوصية للجمعية، وأقرّ بصحة البيانات.</span>
      </label>
      {err.agree && <span role="alert" className="block text-sm text-rose-700">{err.agree}</span>}
      {newsletter && (
        <label className="flex min-h-11 items-start gap-3">
          <input type="checkbox" name="newsletter" defaultChecked={v.newsletter === "on"} className="mt-1 size-5 accent-brand-700" />
          <span>أرغب في الاشتراك في النشرة الإخبارية للجمعية.</span>
        </label>
      )}
      {state.error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-rose-800">{state.error}</p>}
      <button disabled={pending} className={`${btn.primary} w-full text-lg`}>{pending ? "جاري الإرسال…" : "إرسال الطلب"}</button>
    </form>
  );
}
