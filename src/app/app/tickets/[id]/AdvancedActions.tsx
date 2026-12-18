"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { RotateCw, Undo2 } from "lucide-react";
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
    <div className="flex flex-wrap gap-2">
      {canRollback && (
        <button className={btn.secondary} onClick={() => setConfirming(true)} disabled={pending}>
          <Undo2 aria-hidden className="size-4" />
          {t("التراجع عن هذا التغيير")}
        </button>
      )}
      {canRetry && (
        <button className={btn.secondary} aria-busy={pending && !confirming} onClick={() => !pending && run(() => retryAction(ticketId))}>
          <RotateCw aria-hidden className="size-4" />
          {t("إعادة المحاولة")}
        </button>
      )}
      {msg && <p className="w-full text-fg-2">{t(msg)}</p>}

      {confirming && (
        <div role="dialog" aria-modal="true" aria-labelledby="rollback-title" className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center">
          <div className="w-full max-w-sm rounded-xl border border-line bg-surface p-5 shadow-panel">
            <h3 id="rollback-title" className="card__title">{t("متأكد من التراجع؟")}</h3>
            <p className="mt-2 text-fg-2">{t("سترجع المنصة لما كانت عليه قبل هذا الطلب. قد يستغرق ذلك بضع دقائق.")}</p>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button className={btn.secondary} disabled={pending} onClick={() => setConfirming(false)}>
                {t("إلغاء")}
              </button>
              <button className={btn.danger} aria-busy={pending} onClick={() => !pending && run(() => rollbackAction(ticketId))}>
                {t("نعم، تراجع")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
