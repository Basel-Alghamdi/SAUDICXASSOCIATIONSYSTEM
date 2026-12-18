"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { X } from "lucide-react";
import { approveAction, rejectAction } from "../actions";
import { btn, cx } from "@/components/ui";
import { useI18n } from "@/lib/i18n/client";

/**
 * «رفض» and «اعتماد» in the page header (112px each). The rejection reason is written in a side panel,
 * so nothing on the page moves or grows.
 */
export function DecisionPanel({ ticketId }: { ticketId: string }) {
  const router = useRouter();
  const { t } = useI18n();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [which, setWhich] = useState<"approve" | "reject" | null>(null);

  const run = (kind: "approve" | "reject", fn: () => Promise<{ ok: boolean; error?: string }>) => {
    setWhich(kind); // before the transition, so the right button shows busy
    start(async () => {
      setError(null);
      const res = await fn();
      if (!res.ok) setError(res.error ?? "حدث خطأ");
      else setRejecting(false);
      router.refresh();
    });
  };

  useEffect(() => {
    if (!rejecting) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !pending && setRejecting(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [rejecting, pending]);

  return (
    <>
      <div className="flex gap-2">
        <button type="button" disabled={pending} onClick={() => setRejecting(true)} className={cx(btn.secondary, "w-28")}>
          {t("رفض")}
        </button>
        <button
          type="button"
          disabled={pending && which !== "approve"}
          aria-busy={pending && which === "approve"}
          onClick={() => !pending && run("approve", () => approveAction(ticketId))}
          className={cx(btn.primary, "w-28")}
        >
          {t("اعتماد")}
        </button>
      </div>

      {error && !rejecting && (
        <p role="alert" className="toast fixed inset-x-4 bottom-24 z-50 mx-auto w-fit max-w-[calc(100vw-2rem)] lg:bottom-6">
          {t(error)}
        </p>
      )}

      {rejecting && (
        <>
          <div aria-hidden className="fixed inset-0 z-40 bg-black/40" onClick={() => !pending && setRejecting(false)} />
          <div role="dialog" aria-modal="true" aria-labelledby="reject-title" className="side-panel flex flex-col gap-5">
            <div className="flex items-center justify-between gap-3">
              <h2 id="reject-title" className="card__title">{t("رفض")}</h2>
              <button type="button" onClick={() => setRejecting(false)} disabled={pending} aria-label={t("إلغاء")} className={cx(btn.ghost, btn.sm, "w-8 px-0")}>
                <X aria-hidden className="size-4" />
              </button>
            </div>
            <label className="field">
              <span className="field__label">{t("سبب الرفض (يظهر لصاحب الطلب)")}</span>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={4}
                autoFocus
                maxLength={1000}
                className="input"
                placeholder={t("مثال: هذا التغيير مؤجّل للربع القادم")}
              />
              <span role={error ? "alert" : undefined} className={cx("field__help", !!error && "field__help--error")}>
                {error ? t(error) : "\u00a0"}
              </span>
            </label>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                disabled={(pending && which !== "reject") || reason.trim().length < 3}
                aria-busy={pending && which === "reject"}
                onClick={() => !pending && run("reject", () => rejectAction(ticketId, reason))}
                className={cx(btn.danger, "w-full")}
              >
                {t("تأكيد الرفض")}
              </button>
              <button type="button" disabled={pending} onClick={() => setRejecting(false)} className={cx(btn.secondary, "w-full")}>
                {t("إلغاء")}
              </button>
            </div>
          </div>
        </>
      )}
    </>
  );
}
