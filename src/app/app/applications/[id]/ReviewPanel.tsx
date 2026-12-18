"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { approveApplicationAction, boardApproveAction, confirmPaymentAction, rejectApplicationAction, type Result } from "../actions";
import { Field, btn, cx } from "@/components/ui";
import { useI18n } from "@/lib/i18n/client";

type Which = "approve" | "reject" | "board" | "payment";

export function ReviewPanel(props: { id: string; status: string; byAgreement: boolean; canBoard: boolean; isAdmin: boolean; canConfirmPayment: boolean }) {
  const { t } = useI18n();
  const router = useRouter();
  const [amount, setAmount] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const [which, setWhich] = useState<Which | null>(null);
  // Buttons keep their size while working (a spinner replaces the label); a second click is ignored.
  const run = (w: Which, fn: () => Promise<Result>) => {
    if (pending) return;
    setWhich(w);
    start(async () => {
      const r = await fn();
      setMsg(r.ok ? { ok: true, text: r.message ? t(r.message) : t("تم") } : { ok: false, text: t(r.error) });
      router.refresh();
    });
  };
  const busy = (w: Which) => (pending && which === w) || undefined;

  const review = ["submitted", "under_review"].includes(props.status) && props.isAdmin;
  const canReject = review || (props.status === "awaiting_board" && props.isAdmin);
  const board = props.status === "awaiting_board" && props.canBoard;
  const payment = props.status === "awaiting_payment" && props.canConfirmPayment;
  if (!review && !(canReject && rejecting) && !board && !payment && !msg) return null;

  return (
    <section className="card card__body flex flex-col gap-3">
      {review && !rejecting && (
        <>
          {props.byAgreement && (
            <Field label={t("المبلغ المتفق عليه (ريال)")}>
              <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" className="input num" />
            </Field>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btn.primary} aria-busy={busy("approve")} onClick={() => run("approve", () => approveApplicationAction(props.id, amount))}>
              {t("موافقة")}
            </button>
            <button type="button" className={btn.secondary} disabled={pending} onClick={() => setRejecting(true)}>
              {t("اعتذار")}
            </button>
          </div>
        </>
      )}
      {canReject && rejecting && (
        <>
          <Field label={t("سبب الاعتذار (يُرسل لمقدّم الطلب)")}>
            <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} className="input" />
          </Field>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={btn.danger}
              disabled={reason.trim().length < 3}
              aria-busy={busy("reject")}
              onClick={() => run("reject", () => rejectApplicationAction(props.id, reason))}
            >
              {t("تأكيد الاعتذار")}
            </button>
            <button type="button" className={btn.secondary} onClick={() => setRejecting(false)}>
              {t("إلغاء")}
            </button>
          </div>
        </>
      )}
      {board && !rejecting && (
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btn.primary} aria-busy={busy("board")} onClick={() => run("board", () => boardApproveAction(props.id))}>
            {t("موافقة المجلس")}
          </button>
          {props.isAdmin && (
            <button type="button" className={btn.secondary} onClick={() => setRejecting(true)}>
              {t("اعتذار")}
            </button>
          )}
        </div>
      )}
      {payment && (
        <button type="button" className={cx(btn.secondary, "self-start")} aria-busy={busy("payment")} onClick={() => run("payment", () => confirmPaymentAction(props.id))}>
          {t("تأكيد استلام الدفع يدوياً (تحويل بنكي)")}
        </button>
      )}
      {msg && (
        <p role={msg.ok ? "status" : "alert"} className={cx("text-sm", msg.ok ? "text-success-fg" : "text-danger-fg")}>
          {msg.text}
        </p>
      )}
    </section>
  );
}
