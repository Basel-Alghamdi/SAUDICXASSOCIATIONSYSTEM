"use client";

import { useActionState } from "react";
import { registerAction, type RegisterState } from "../actions";
import { btn, cx } from "@/components/ui";

const input = "min-h-12 w-full rounded-2xl border bg-night-950 px-4 text-base focus:border-cyan-300 focus:outline-none";

export function RegisterForm({ slug, membersOnly }: { slug: string; membersOnly: boolean }) {
  const [state, action, pending] = useActionState<RegisterState, FormData>(registerAction, {});
  const err = state.fieldErrors ?? {};
  const v = state.values ?? {};
  const f = (name: string, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="block">
      <span className="mb-1.5 block font-semibold">{label}</span>
      <input name={name} defaultValue={v[name] ?? ""} {...props} className={cx(input, err[name] ? "border-coral-400" : "border-night-700", props.dir === "ltr" && "text-start")} />
      {err[name] && <span role="alert" className="mt-1 block text-sm text-coral-400">{err[name]}</span>}
    </label>
  );
  return (
    <form action={action} className="space-y-4" noValidate>
      <input type="hidden" name="slug" value={slug} />
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      {f("name", "الاسم الكامل", { autoComplete: "name" })}
      {f("email", "البريد الإلكتروني", { type: "email", inputMode: "email", dir: "ltr", autoComplete: "email" })}
      {f("phone", "رقم الجوال", { type: "tel", inputMode: "tel", dir: "ltr", autoComplete: "tel", placeholder: "05XXXXXXXX" })}
      <fieldset>
        <legend className="mb-1.5 font-semibold">هل أنت عضو في الجمعية؟</legend>
        <div className="grid grid-cols-2 gap-2">
          {[["yes", "نعم"], ["no", "لا"]].map(([k, label]) => (
            <label key={k} className="flex min-h-12 cursor-pointer items-center justify-center rounded-full border border-night-700 has-checked:border-brand-500 has-checked:bg-brand-50 has-checked:text-brand-300">
              <input type="radio" name="is_member" value={k} defaultChecked={(v.is_member ?? (membersOnly ? "yes" : "no")) === k} className="sr-only" />
              {label}
            </label>
          ))}
        </div>
        {membersOnly && <p className="mt-1 text-sm text-cream-200">هذه الفعالية للأعضاء: سجّل بنفس بريد عضويتك.</p>}
      </fieldset>
      {state.error && <p role="alert" className="rounded-2xl bg-rose-50 p-3 text-rose-800">{state.error}</p>}
      <button className={cx(btn.primary, "w-full text-lg")} disabled={pending}>{pending ? "جاري التسجيل…" : "سجّلني"}</button>
    </form>
  );
}
