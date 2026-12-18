"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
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
  const panel = useRef<HTMLDivElement>(null);
  const run = (fn: () => Promise<Result>) =>
    start(async () => {
      const r = await fn();
      setMsg(r.ok ? { ok: true, text: r.message } : { ok: false, text: r.error });
      setConfirming(null);
      router.refresh();
    });
  const a = props.audience;

  // The confirmation opens in a side panel: focus it, and Escape closes it.
  useEffect(() => {
    if (!confirming) return;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setConfirming(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirming]);

  return (
    <div className="flex flex-col gap-5">
      {props.status === "draft" && a && (
        <>
          <div className="rounded-lg bg-subtle px-4 py-3">
            <p className="text-sm text-fg-2">
              {t("المستلمون:")} <b className="num text-2xl font-semibold leading-8 text-fg">{a.total}</b>
            </p>
            <p className="text-[13px] leading-5 text-fg-3">{t("حقيقي: {real} · تجريبي (لن يُرسل لهم، ويُسجَّلون «تجريبي»): {demo}", { real: a.real, demo: a.demo })}</p>
          </div>
          <div className="field">
            <label className="field__label" htmlFor="test-to">{t("تجربة الإرسال لنفسي")}</label>
            <div className="flex gap-2">
              <input id="test-to" type="email" value={testTo} onChange={(e) => setTestTo(e.target.value)} dir="ltr" className="input mono min-w-0 flex-1 text-start" />
              <button type="button" className={btn.secondary} disabled={pending} onClick={() => run(() => testSendAction(props.id, testTo))}>{t("أرسل تجربة")}</button>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 border-t border-line pt-4">
            <button type="button" className={btn.primary} disabled={pending || a.total === 0} onClick={() => setConfirming("now")}>{t("أرسل الآن")}</button>
            <button type="button" className={btn.secondary} disabled={pending || a.total === 0} onClick={() => setConfirming("schedule")}>{t("جدولة")}</button>
          </div>
        </>
      )}
      {confirming && a && (
        <div ref={panel} tabIndex={-1} role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" className="side-panel flex flex-col gap-4 outline-none">
          <h2 id="confirm-title" className="text-lg font-semibold leading-7">{t("تأكيد قبل الإرسال")}</h2>
          <p className="text-sm leading-6 text-fg-2">
            {t("بترسل هذه الحملة لـ")} <b className="num text-fg">{a.total}</b> {t("مستلم ({real} حقيقي، {demo} تجريبي لن يُرسل لهم).", { real: a.real, demo: a.demo })}
          </p>
          {confirming === "schedule" && (
            <label className="field">
              <span className="field__label">{t("موعد الإرسال (بتوقيت الرياض)")}</span>
              <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} className="input" />
              <span className="field__help">&nbsp;</span>
            </label>
          )}
          <div className="flex flex-col gap-2">
            <button
              type="button"
              className={cx(btn.primary, "w-full")}
              disabled={pending || (confirming === "schedule" && !when)}
              aria-busy={pending || undefined}
              onClick={() => run(() => launchAction(props.id, a.total, confirming === "schedule" ? when : null))}
            >
              {confirming === "now" ? t("نعم، أرسل لـ {n}", { n: a.total }) : t("نعم، جدولها")}
            </button>
            <button type="button" className={cx(btn.secondary, "w-full")} onClick={() => setConfirming(null)}>{t("رجوع")}</button>
          </div>
        </div>
      )}
      {props.status === "scheduled" && (
        <div>
          <button type="button" className={btn.secondary} disabled={pending} aria-busy={pending || undefined} onClick={() => run(() => cancelAction(props.id))}>{t("إلغاء الجدولة")}</button>
        </div>
      )}
      {props.status === "sending" && <p className="notice">{t("قيد الإرسال؛ ما تبقى يُرسل تلقائياً ضمن حد الإرسال اليومي.")}</p>}
      {props.status === "sent" && (
        <div className="flex flex-col items-start gap-3">
          <p className="text-sm text-fg-2">{t("اكتمل الإرسال.")}</p>
          {props.canFollowUp && (
            <button type="button" className={btn.primary} disabled={pending} aria-busy={pending || undefined} onClick={() => run(() => followUpAction(props.id))}>
              {t("أعد الإرسال لمن لم يتفاعل ({n})", { n: props.nonActors })}
            </button>
          )}
        </div>
      )}
      {msg && <p role="status" className={cx("rounded-lg px-3 py-2 text-[13px] leading-5", msg.ok ? "bg-success-bg text-success-fg" : "bg-danger-bg text-danger-fg")}>{t(msg.text)}</p>}
    </div>
  );
}
