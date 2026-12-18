"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { payAction } from "../../actions";
import { btn } from "@/components/ui";

export function PayButtons({ token, mode }: { token: string; mode: "tap" | "mock" }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const run = (fn: (t: string) => Promise<{ error?: string }>) =>
    start(async () => {
      const res = await fn(token);
      if (res?.error) setError(res.error);
    });
  return (
    <div className="space-y-3">
      {mode === "tap" ? (
        <button disabled={pending} onClick={() => run(payAction)} className={`${btn.primary} w-full text-lg`}>
          {pending ? "جاري التحويل…" : "ادفع بالبطاقة أو مدى أو Apple Pay"}
        </button>
      ) : (
        <>
          <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
            <strong>دفع تجريبي:</strong> بوابة الدفع غير مفعّلة في هذه النسخة. ستنتقل لصفحة دفع تجريبية تحاكي بوابة الدفع الحقيقية وتمرّ بنفس خطوات التفعيل، دون خصم أي مبلغ.
          </p>
          {/* Same journey as real payments: leave for the checkout page, come back to the status page. */}
          <Link href={`/checkout/${token}`} className={`${btn.primary} w-full text-lg`}>
            متابعة للدفع
          </Link>
        </>
      )}
      {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-rose-800">{error}</p>}
    </div>
  );
}
