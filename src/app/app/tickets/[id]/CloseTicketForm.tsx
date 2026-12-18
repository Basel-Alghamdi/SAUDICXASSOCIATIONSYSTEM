"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { closeTicketAction } from "../actions";
import { btn, cx } from "@/components/ui";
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
      <div className="flex flex-col gap-2">
        <button className={cx(btn.secondary, "self-start")} onClick={() => setOpen(true)}>
          {t("إغلاق الطلب")}
        </button>
        {msg && <p className="text-fg-2">{t(msg)}</p>}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-line p-4">
      <label className="field">
        <span className="field__label">{t("سبب الإغلاق (يظهر لصاحب الطلب)")}</span>
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={2}
          maxLength={1000}
          autoFocus
          className="input"
          placeholder={t("مثال: مكرر للطلب T-0004")}
        />
        <span className="field__help">{msg ? t(msg) : "\u00a0"}</span>
      </label>
      <div className="flex flex-wrap gap-2">
        <button
          className={btn.danger}
          disabled={reason.trim().length < 3 && !pending}
          aria-busy={pending}
          onClick={() =>
            !pending &&
            start(async () => {
              const res = await closeTicketAction(ticketId, reason);
              setMsg(res.ok ? (res.message ?? "تم") : res.error);
              if (res.ok) setOpen(false);
              router.refresh();
            })
          }
        >
          {t("تأكيد الإغلاق")}
        </button>
        <button className={btn.secondary} disabled={pending} onClick={() => setOpen(false)}>
          {t("إلغاء")}
        </button>
      </div>
    </div>
  );
}
