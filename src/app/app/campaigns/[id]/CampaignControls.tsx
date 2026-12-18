"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { cancelAction, followUpAction, launchAction, testSendAction, type Result } from "../actions";
import { btn, cx } from "@/components/ui";
import type { CampaignStatus } from "@/features/campaigns/model";

export function CampaignControls(props: { id: string; status: CampaignStatus; audience: { total: number; real: number; demo: number } | null; myEmail: string; canFollowUp: boolean; nonActors: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [testTo, setTestTo] = useState(props.myEmail);
  const [confirming, setConfirming] = useState<null | "now" | "schedule">(null);
  const [when, setWhen] = useState("");
  const run = (fn: () => Promise<Result>) =>
    start(async () => {
      const r = await fn();
      setMsg(r.ok ? { ok: true, text: r.message } : { ok: false, text: r.error });
      setConfirming(null);
      router.refresh();
    });
  const a = props.audience;

  return (
    <div className="space-y-4">
      {props.status === "draft" && a && (
        <>
          <p className="rounded-2xl bg-night-950 p-3">
            المستلمون: <b className="font-latin text-xl text-cyan-300">{a.total}</b>
            <span className="block text-sm text-mist">حقيقي: {a.real} · تجريبي (لن يُرسل لهم، ويُسجَّلون «تجريبي»): {a.demo}</span>
          </p>
          <div>
            <label className="mb-1.5 block font-semibold" htmlFor="test-to">تجربة الإرسال لنفسي</label>
            <div className="flex gap-2">
              <input id="test-to" value={testTo} onChange={(e) => setTestTo(e.target.value)} dir="ltr" className="min-h-12 min-w-0 flex-1 rounded-2xl border border-night-700 bg-night-950 px-4 text-start" />
              <button className={btn.secondary} disabled={pending} onClick={() => run(() => testSendAction(props.id, testTo))}>أرسل تجربة</button>
            </div>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <button className={btn.primary} disabled={pending || a.total === 0} onClick={() => setConfirming("now")}>أرسل الآن</button>
            <button className={btn.secondary} disabled={pending || a.total === 0} onClick={() => setConfirming("schedule")}>جدولة</button>
          </div>
        </>
      )}
      {confirming && a && (
        <div role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" className="rounded-3xl border-2 border-cream-200 bg-night-950 p-4">
          <p id="confirm-title" className="text-lg font-black">تأكيد قبل الإرسال</p>
          <p className="mt-1">
            بترسل هذه الحملة لـ <b className="font-latin text-cream-200">{a.total}</b> مستلم ({a.real} حقيقي، {a.demo} تجريبي لن يُرسل لهم).
          </p>
          {confirming === "schedule" && (
            <label className="mt-3 block">
              <span className="mb-1 block text-sm">موعد الإرسال (بتوقيت الرياض)</span>
              <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} className="min-h-12 w-full rounded-2xl border border-night-700 bg-night-900 px-4" />
            </label>
          )}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button className={btn.primary} disabled={pending || (confirming === "schedule" && !when)} onClick={() => run(() => launchAction(props.id, a.total, confirming === "schedule" ? when : null))}>
              {pending ? "جاري…" : confirming === "now" ? `نعم، أرسل لـ ${a.total}` : "نعم، جدولها"}
            </button>
            <button className={btn.secondary} onClick={() => setConfirming(null)}>رجوع</button>
          </div>
        </div>
      )}
      {props.status === "scheduled" && <button className={btn.secondary} disabled={pending} onClick={() => run(() => cancelAction(props.id))}>إلغاء الجدولة</button>}
      {props.status === "sending" && <p className="text-cream-200">قيد الإرسال؛ ما تبقى يُرسل تلقائياً ضمن حد الإرسال اليومي.</p>}
      {props.status === "sent" && (
        <div>
          <p className="text-mist">اكتمل الإرسال.</p>
          {props.canFollowUp && (
            <button className={cx(btn.primary, "mt-2")} disabled={pending} onClick={() => run(() => followUpAction(props.id))}>
              أعد الإرسال لمن لم يتفاعل ({props.nonActors})
            </button>
          )}
        </div>
      )}
      {msg && <p role="status" className={cx("rounded-2xl p-3 text-sm", msg.ok ? "bg-emerald-50 text-emerald-900" : "bg-rose-50 text-rose-800")}>{msg.text}</p>}
    </div>
  );
}
