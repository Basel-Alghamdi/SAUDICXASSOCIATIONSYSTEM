"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { cancelAction, followUpAction, launchAction, testSendAction, type Result } from "../actions";
import { btn, cx } from "@/components/ui";
import type { CampaignStatus } from "@/features/campaigns/model";
import { useI18n } from "@/lib/i18n/client";

export function CampaignControls(props: { id: string; status: CampaignStatus; audience: { total: number; real: number; demo: number } | null; myEmail: string; canFollowUp: boolean; nonActors: number }) {
  const router = useRouter();
  const { t } = useI18n();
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
            {t("المستلمون:")} <b className="font-latin text-xl text-cyan-300">{a.total}</b>
            <span className="block text-sm text-mist">{t("حقيقي: {real} · تجريبي (لن يُرسل لهم، ويُسجَّلون «تجريبي»): {demo}", { real: a.real, demo: a.demo })}</span>
          </p>
          <div>
            <label className="mb-1.5 block font-semibold" htmlFor="test-to">{t("تجربة الإرسال لنفسي")}</label>
            <div className="flex gap-2">
              <input id="test-to" value={testTo} onChange={(e) => setTestTo(e.target.value)} dir="ltr" className="min-h-12 min-w-0 flex-1 rounded-2xl border border-night-700 bg-night-950 px-4 text-start" />
              <button className={btn.secondary} disabled={pending} onClick={() => run(() => testSendAction(props.id, testTo))}>{t("أرسل تجربة")}</button>
            </div>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <button className={btn.primary} disabled={pending || a.total === 0} onClick={() => setConfirming("now")}>{t("أرسل الآن")}</button>
            <button className={btn.secondary} disabled={pending || a.total === 0} onClick={() => setConfirming("schedule")}>{t("جدولة")}</button>
          </div>
        </>
      )}
      {confirming && a && (
        <div role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" className="rounded-3xl border-2 border-cream-200 bg-night-950 p-4">
          <p id="confirm-title" className="text-lg font-black">{t("تأكيد قبل الإرسال")}</p>
          <p className="mt-1">
            {t("بترسل هذه الحملة لـ")} <b className="font-latin text-cream-200">{a.total}</b> {t("مستلم ({real} حقيقي، {demo} تجريبي لن يُرسل لهم).", { real: a.real, demo: a.demo })}
          </p>
          {confirming === "schedule" && (
            <label className="mt-3 block">
              <span className="mb-1 block text-sm">{t("موعد الإرسال (بتوقيت الرياض)")}</span>
              <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} className="min-h-12 w-full rounded-2xl border border-night-700 bg-night-900 px-4" />
            </label>
          )}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button className={btn.primary} disabled={pending || (confirming === "schedule" && !when)} onClick={() => run(() => launchAction(props.id, a.total, confirming === "schedule" ? when : null))}>
              {pending ? t("جاري…") : confirming === "now" ? t("نعم، أرسل لـ {n}", { n: a.total }) : t("نعم، جدولها")}
            </button>
            <button className={btn.secondary} onClick={() => setConfirming(null)}>{t("رجوع")}</button>
          </div>
        </div>
      )}
      {props.status === "scheduled" && <button className={btn.secondary} disabled={pending} onClick={() => run(() => cancelAction(props.id))}>{t("إلغاء الجدولة")}</button>}
      {props.status === "sending" && <p className="text-cream-200">{t("قيد الإرسال؛ ما تبقى يُرسل تلقائياً ضمن حد الإرسال اليومي.")}</p>}
      {props.status === "sent" && (
        <div>
          <p className="text-mist">{t("اكتمل الإرسال.")}</p>
          {props.canFollowUp && (
            <button className={cx(btn.primary, "mt-2")} disabled={pending} onClick={() => run(() => followUpAction(props.id))}>
              {t("أعد الإرسال لمن لم يتفاعل ({n})", { n: props.nonActors })}
            </button>
          )}
        </div>
      )}
      {msg && <p role="status" className={cx("rounded-2xl p-3 text-sm", msg.ok ? "bg-emerald-50 text-emerald-900" : "bg-rose-50 text-rose-800")}>{t(msg.text)}</p>}
    </div>
  );
}
