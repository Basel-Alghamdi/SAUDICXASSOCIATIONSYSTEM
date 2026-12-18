"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { closeTicketAction } from "../actions";
import { btn } from "@/components/ui";
import { useI18n } from "@/lib/i18n/client";

/** Admin-only team cleanup: close a ticket with a reason (shown to the requester, logged in audit). */
export function CloseTicketForm({ ticketId }: { ticketId: string }) {
  const router = useRouter();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!open) {
    return (
      <button className={btn.secondary} onClick={() => setOpen(true)}>
        {t("إغلاق الطلب")}
      </button>
    );
  }
  return (
    <div className="w-full space-y-2 rounded-xl border border-slate-200 p-3">
      <label className="block">
        <span className="mb-1 block font-semibold">{t("سبب الإغلاق (يظهر لصاحب الطلب)")}</span>
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={2}
          maxLength={1000}
          autoFocus
          className="w-full rounded-xl border border-slate-300 p-3 text-base focus:border-brand-600 focus:outline-none"
          placeholder={t("مثال: مكرر للطلب T-0004")}
        />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <button
          className={btn.danger}
          disabled={pending || reason.trim().length < 3}
          onClick={() =>
            start(async () => {
              const res = await closeTicketAction(ticketId, reason);
              setMsg(res.ok ? (res.message ?? "تم") : res.error);
              if (res.ok) setOpen(false);
              router.refresh();
            })
          }
        >
          {pending ? "…" : t("تأكيد الإغلاق")}
        </button>
        <button className={btn.secondary} disabled={pending} onClick={() => setOpen(false)}>
          {t("إلغاء")}
        </button>
      </div>
      {msg && <p className="text-slate-700">{t(msg)}</p>}
    </div>
  );
}
