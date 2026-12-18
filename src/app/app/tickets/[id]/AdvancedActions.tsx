"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { retryAction, rollbackAction } from "../actions";
import { btn } from "@/components/ui";
import { useI18n } from "@/lib/i18n/client";

export function AdvancedActions({ ticketId, canRollback, canRetry }: { ticketId: string; canRollback: boolean; canRetry: boolean }) {
  const router = useRouter();
  const { t } = useI18n();
  const [confirming, setConfirming] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const run = (fn: () => Promise<{ ok: boolean; error?: string; message?: string }>) =>
    start(async () => {
      const res = await fn();
      setMsg(res.ok ? (res.message ?? "تم.") : (res.error ?? "حدث خطأ"));
      setConfirming(false);
      router.refresh();
    });

  if (!canRollback && !canRetry) return null;
  return (
    <div className="mt-4 flex flex-wrap gap-3">
      {canRollback && (
        <button className={btn.secondary} onClick={() => setConfirming(true)} disabled={pending}>
          ↩︎ {t("التراجع عن هذا التغيير")}
        </button>
      )}
      {canRetry && (
        <button className={btn.secondary} onClick={() => run(() => retryAction(ticketId))} disabled={pending}>
          {t("إعادة المحاولة")}
        </button>
      )}
      {msg && <p className="w-full text-slate-700">{t(msg)}</p>}

      {confirming && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 sm:items-center">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl">
            <h3 className="text-lg font-bold">{t("متأكد من التراجع؟")}</h3>
            <p className="mt-2 text-slate-600">{t("سترجع المنصة لما كانت عليه قبل هذا الطلب. قد يستغرق ذلك بضع دقائق.")}</p>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <button className={btn.danger} disabled={pending} onClick={() => run(() => rollbackAction(ticketId))}>
                {pending ? "…" : t("نعم، تراجع")}
              </button>
              <button className={btn.secondary} disabled={pending} onClick={() => setConfirming(false)}>
                {t("إلغاء")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
