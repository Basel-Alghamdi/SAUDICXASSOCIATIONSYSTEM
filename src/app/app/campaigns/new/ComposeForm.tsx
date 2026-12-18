"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { audienceAction, createCampaignAction, type ComposeState } from "../actions";
import { Field, btn, cx } from "@/components/ui";
import { SEGMENT_TYPES, type SegmentType } from "@/features/campaigns/model";
import { useI18n } from "@/lib/i18n/client";

export function ComposeForm({ events, plans, defaults }: { events: { id: string; title: string }[]; plans: { code: string; name: string }[]; defaults?: { segment?: SegmentType; event_id?: string } }) {
  const { t } = useI18n();
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [ctaLabel, setCtaLabel] = useState("");
  const [ctaUrl, setCtaUrl] = useState("");
  const [type, setType] = useState<SegmentType>(defaults?.segment ?? "all_active");
  const [eventId, setEventId] = useState(defaults?.event_id ?? events[0]?.id ?? "");
  const [plan, setPlan] = useState(plans[0]?.code ?? "");
  const [count, setCount] = useState<{ total: number; real: number; demo: number } | { error: string } | null>(null);
  const [state, setState] = useState<ComposeState>({});
  const [pending, start] = useTransition();
  const segment = { type, ...(type === "event_attendees" ? { event_id: eventId } : {}), ...(type === "plan" ? { plan_code: plan } : {}) };
  const segKey = JSON.stringify(segment);

  useEffect(() => {
    let live = true;
    audienceAction(JSON.parse(segKey)).then((r) => live && setCount(r));
    return () => {
      live = false;
    };
  }, [segKey]);

  const err = state.fieldErrors ?? {};
  const optional = <span className="font-normal text-fg-3">{t("(اختياري)")}</span>;
  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => setState(await createCampaignAction({ subject, body, cta_label: ctaLabel, cta_url: ctaUrl, segment })));
      }}
    >
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="card card__body flex flex-col gap-4">
          <fieldset className="field">
            <legend className="field__label mb-1.5">{t("لمين؟ (الشريحة)")}</legend>
            <select name="segment" value={type} onChange={(e) => setType(e.target.value as SegmentType)} className="input">
              {(Object.keys(SEGMENT_TYPES) as SegmentType[]).filter((k) => k !== "non_actors").map((k) => (
                <option key={k} value={k}>{t(SEGMENT_TYPES[k])}</option>
              ))}
            </select>
            {type === "event_attendees" && (
              <select name="event" value={eventId} onChange={(e) => setEventId(e.target.value)} className="input" aria-label={t("الفعالية")}>
                {events.map((ev) => <option key={ev.id} value={ev.id}>{ev.title}</option>)}
              </select>
            )}
            {type === "plan" && (
              <select name="plan" value={plan} onChange={(e) => setPlan(e.target.value)} className="input" aria-label={t("نوع العضوية")}>
                {plans.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}
              </select>
            )}
            <p role="status" className={cx("field__help", count && "error" in count && "field__help--error")}>
              {count === null ? t("جاري حساب المستلمين…") : "error" in count ? t(count.error) : (
                <>
                  <b className="num font-semibold text-fg">{count.total}</b> {t("مستلم")}
                  {count.demo > 0 && <> · {t("منهم {n} عنوان تجريبي لن يُرسل له", { n: count.demo })}</>}
                </>
              )}
            </p>
          </fieldset>

          <Field label={t("العنوان|subject")} help={t("يظهر كعنوان الإيميل في صندوق الوارد.")} error={err.subject && t(err.subject === "العنوان قصير" ? "العنوان قصير|subject" : err.subject)}>
            <input name="subject" value={subject} onChange={(e) => setSubject(e.target.value)} className="input" aria-invalid={!!err.subject || undefined} placeholder={t("مثال: ندعوك لملتقى تجربة العميل")} />
          </Field>

          <Field label={t("نص الرسالة")} help={t("نبدأ تلقائياً بـ «أهلاً» واسم العضو.")} error={err.body && t(err.body)}>
            <textarea name="body" value={body} onChange={(e) => setBody(e.target.value)} rows={7} className="input min-h-[168px]" aria-invalid={!!err.body || undefined} placeholder={t("اكتب الرسالة بالعربي. سطر فاضي = فقرة جديدة.")} />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={<>{t("نص الزر")} {optional}</>} help={t("نقيس التفاعل بالضغط عليه.")} error={err.cta_label && t(err.cta_label)}>
              <input name="cta_label" value={ctaLabel} onChange={(e) => setCtaLabel(e.target.value)} className="input" aria-invalid={!!err.cta_label || undefined} placeholder={t("سجّل الآن")} />
            </Field>
            <Field label={t("رابط الزر")} help={t("مطلوب إذا كتبت نص الزر.")} error={err.cta_url && t(err.cta_url)}>
              <input name="cta_url" value={ctaUrl} onChange={(e) => setCtaUrl(e.target.value)} dir="ltr" className="input text-start" aria-invalid={!!err.cta_url || undefined} placeholder="https://" />
            </Field>
          </div>
        </div>

        {/* What the member receives: our logo, the greeting the email template adds, the message, the button and the footer line. */}
        <aside aria-label={t("معاينة الإيميل")} className="lg:sticky lg:top-8">
          <p className="mb-2 text-[13px] leading-5 text-fg-3">{t("معاينة الإيميل")}</p>
          <div className="card overflow-hidden">
            <div className="border-b border-line bg-subtle px-5 py-3">
              <p className="text-xs leading-5 text-fg-3">{t("من: جمعية تجربة العميل")}</p>
              <p className="truncate text-sm font-semibold">{subject.trim() || t("العنوان يظهر هنا")}</p>
            </div>
            <div className="px-5 py-5">
              <span role="img" aria-label={t("جمعية تجربة العميل")} className="cx-logo h-8" />
              {/* Sample greeting from the member-facing email, which is always Arabic. */}
              <p className="mt-4 font-medium" dir="rtl">أهلاً نورة،</p>
              <div className={cx("mt-2 whitespace-pre-line break-words text-sm leading-6", !body.trim() && "text-fg-2")} dir="auto">{body.trim() || t("نص الرسالة يظهر هنا.")}</div>
              {ctaLabel.trim() && <span className="mt-4 inline-flex h-10 items-center rounded-lg bg-action px-4 text-sm font-medium text-on-accent">{ctaLabel}</span>}
              <p className="mt-5 border-t border-line pt-3 text-xs leading-5 text-fg-3">{t("هذه رسالة آلية من منصة مدار.")}</p>
            </div>
          </div>
        </aside>
      </div>

      {/* The one primary action, in a bar that stays at the bottom of the screen (above the phone menu). */}
      <div className="form-footer max-lg:bottom-[calc(4rem_+_env(safe-area-inset-bottom))]">
        <div className="flex gap-2">
          <button type="submit" className={btn.primary} disabled={pending} aria-busy={pending || undefined}>{t("حفظ ومراجعة قبل الإرسال")}</button>
          <Link href="/app/campaigns" className={btn.secondary}>{t("إلغاء")}</Link>
        </div>
        {state.error ? (
          <p role="alert" className="text-[13px] leading-5 text-danger-fg">{t(state.error === "العنوان قصير" ? "العنوان قصير|subject" : state.error)}</p>
        ) : (
          <p className="text-[13px] leading-5 text-fg-3">{t("ما يُرسل شي قبل ما تراجع الحملة.")}</p>
        )}
      </div>
    </form>
  );
}
