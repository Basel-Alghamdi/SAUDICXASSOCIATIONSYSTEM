"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { approveAction, rejectAction } from "../actions";
import { btn } from "@/components/ui";
import { useI18n } from "@/lib/i18n/client";

export function DecisionPanel({ ticketId }: { ticketId: string }) {
  const router = useRouter();
  const { t } = useI18n();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      setError(null);
      const res = await fn();
      if (!res.ok) setError(res.error ?? "حدث خطأ");
      router.refresh();
    });

  return (
    <div className="sticky bottom-20 z-10 rounded-2xl border border-slate-200 bg-white p-4 shadow-lg lg:static lg:shadow-sm">
      {!rejecting ? (
        <div className="grid grid-cols-2 gap-3">
          <button disabled={pending} onClick={() => run(() => approveAction(ticketId))} className={`${btn.primary} min-h-14 text-lg`}>
            {pending ? "…" : t("اعتماد")}
          </button>
          <button disabled={pending} onClick={() => setRejecting(true)} className={`${btn.secondary} min-h-14 text-lg`}>
            {t("رفض")}
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          <label className="block">
            <span className="mb-1.5 block font-semibold">{t("سبب الرفض (يظهر لصاحب الطلب)")}</span>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              autoFocus
              maxLength={1000}
              className="w-full rounded-xl border border-slate-300 p-3 text-base focus:border-brand-600 focus:outline-none"
              placeholder={t("مثال: هذا التغيير مؤجّل للربع القادم")}
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <button
              disabled={pending || reason.trim().length < 3}
              onClick={() => run(() => rejectAction(ticketId, reason))}
              className={btn.danger}
            >
              {pending ? "…" : t("تأكيد الرفض")}
            </button>
            <button disabled={pending} onClick={() => setRejecting(false)} className={btn.secondary}>
              {t("إلغاء")}
            </button>
          </div>
        </div>
      )}
      {error && <p role="alert" className="mt-3 rounded-xl bg-rose-50 p-3 text-rose-800">{t(error)}</p>}
    </div>
  );
}
