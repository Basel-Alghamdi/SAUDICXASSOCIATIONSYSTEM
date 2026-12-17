"use client";

import { useActionState } from "react";
import { signIn, type LoginState } from "./actions";
import { btn } from "@/components/ui";

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(signIn, {});
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <label className="block">
        <span className="mb-1.5 block font-medium text-slate-700">البريد الإلكتروني</span>
        <input
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          required
          dir="ltr"
          className="min-h-12 w-full rounded-xl border border-slate-300 px-4 text-start text-base focus:border-brand-600 focus:outline-none"
        />
      </label>
      <label className="block">
        <span className="mb-1.5 block font-medium text-slate-700">كلمة المرور</span>
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
          dir="ltr"
          className="min-h-12 w-full rounded-xl border border-slate-300 px-4 text-start text-base focus:border-brand-600 focus:outline-none"
        />
      </label>
      {state.error && (
        <p role="alert" className="rounded-xl bg-rose-50 p-3 text-rose-800">
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className={`${btn.primary} w-full`}>
        {pending ? "جاري الدخول…" : "دخول"}
      </button>
    </form>
  );
}
