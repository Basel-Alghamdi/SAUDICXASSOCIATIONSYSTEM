"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { approveApplicationAction, boardApproveAction, confirmPaymentAction, rejectApplicationAction, type Result } from "../actions";
import { btn } from "@/components/ui";

export function ReviewPanel(props: { id: string; status: string; byAgreement: boolean; canBoard: boolean; isAdmin: boolean; canConfirmPayment: boolean }) {
  const router = useRouter();
  const [amount, setAmount] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<Result>) =>
    start(async () => {
      const r = await fn();
      setMsg(r.ok ? { ok: true, text: r.message ?? "تم" } : { ok: false, text: r.error });
      router.refresh();
    });

  const review = ["submitted", "under_review"].includes(props.status) && props.isAdmin;
  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      {review && !rejecting && (
        <>
          {props.byAgreement && (
            <label className="block">
              <span className="mb-1 block font-semibold">المبلغ المتفق عليه (ريال)</span>
              <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" className="min-h-12 w-full rounded-xl border border-slate-300 px-4" />
            </label>
          )}
          <div className="grid grid-cols-2 gap-3">
            <button className={`${btn.primary} min-h-14 text-lg`} disabled={pending} onClick={() => run(() => approveApplicationAction(props.id, amount))}>
              موافقة
            </button>
            <button className={`${btn.secondary} min-h-14 text-lg`} disabled={pending} onClick={() => setRejecting(true)}>
              اعتذار
            </button>
          </div>
        </>
      )}
      {(review || (props.status === "awaiting_board" && props.isAdmin)) && rejecting && (
        <div className="space-y-2">
          <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} placeholder="سبب الاعتذار (يُرسل لمقدّم الطلب)" className="w-full rounded-xl border border-slate-300 p-3" />
          <div className="grid grid-cols-2 gap-3">
            <button className={btn.danger} disabled={pending || reason.trim().length < 3} onClick={() => run(() => rejectApplicationAction(props.id, reason))}>تأكيد الاعتذار</button>
            <button className={btn.secondary} onClick={() => setRejecting(false)}>إلغاء</button>
          </div>
        </div>
      )}
      {props.status === "awaiting_board" && props.canBoard && !rejecting && (
        <div className="grid grid-cols-2 gap-3">
          <button className={`${btn.primary} min-h-14`} disabled={pending} onClick={() => run(() => boardApproveAction(props.id))}>موافقة المجلس</button>
          {props.isAdmin && <button className={`${btn.secondary} min-h-14`} onClick={() => setRejecting(true)}>اعتذار</button>}
        </div>
      )}
      {props.status === "awaiting_payment" && props.canConfirmPayment && (
        <button className={`${btn.secondary} w-full`} disabled={pending} onClick={() => run(() => confirmPaymentAction(props.id))}>
          تأكيد استلام الدفع يدوياً (تحويل بنكي)
        </button>
      )}
      {msg && <p role={msg.ok ? "status" : "alert"} className={msg.ok ? "text-emerald-800" : "text-rose-800"}>{msg.text}</p>}
    </div>
  );
}
