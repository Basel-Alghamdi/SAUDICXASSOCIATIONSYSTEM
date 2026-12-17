"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { submitTicketAction, type SubmitState } from "../actions";
import { btn } from "@/components/ui";

export function NewTicketForm() {
  const [state, action, pending] = useActionState<SubmitState, FormData>(submitTicketAction, {});
  const [fileNames, setFileNames] = useState<string[]>([]);

  if (state.ok && state.number) {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-white p-6 text-center shadow-sm">
        <div aria-hidden className="mx-auto mb-3 flex size-16 items-center justify-center rounded-full bg-emerald-100 text-3xl">✓</div>
        <h2 className="text-xl font-bold">تم استلام طلبك، بانتظار الاعتماد</h2>
        <p className="mt-2 text-slate-600">
          رقم الطلب: <strong className="ltr text-slate-900">{state.number}</strong>
        </p>
        <p className="mt-1 text-slate-500">بنرسل لك إيميل أول ما ينتهي التنفيذ.</p>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Link href={`/app/tickets/${state.ticketId}`} className={btn.primary}>عرض الطلب</Link>
          <Link href="/app/tickets/mine" className={btn.secondary}>طلباتي</Link>
        </div>
      </div>
    );
  }

  return (
    <form action={action} className="space-y-5">
      <label className="block">
        <span className="mb-2 block text-lg font-semibold">اكتب طلبك بكلامك</span>
        <textarea
          name="description"
          required
          minLength={5}
          maxLength={5000}
          rows={7}
          placeholder="مثال: نبغى نضيف فلتر حسب نوع العضوية في صفحة الأعضاء"
          className="w-full rounded-2xl border border-slate-300 bg-white p-4 text-lg leading-relaxed shadow-sm focus:border-brand-600 focus:outline-none"
        />
        <span className="mt-1 block text-sm text-slate-500">اشرح وش تبغى يتغيّر ووين. ما يحتاج كلام تقني.</span>
      </label>

      <div>
        <span className="mb-2 block font-semibold">صورة توضيحية (اختياري)</span>
        <label className="flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 bg-white px-4 text-slate-600 hover:border-brand-500">
          <span aria-hidden>📷</span>
          <span>{fileNames.length ? fileNames.join("، ") : "إرفاق لقطة شاشة"}</span>
          <input
            type="file"
            name="screenshots"
            accept="image/*"
            multiple
            className="sr-only"
            onChange={(e) => setFileNames(Array.from(e.target.files ?? []).map((f) => f.name).slice(0, 3))}
          />
        </label>
      </div>

      {state.error && (
        <p role="alert" className="rounded-xl bg-rose-50 p-3 text-rose-800">{state.error}</p>
      )}

      <button type="submit" disabled={pending} className={`${btn.primary} w-full text-lg`}>
        {pending ? "جاري الإرسال…" : "إرسال"}
      </button>
    </form>
  );
}
