"use client";

import { useEffect, useState, useTransition } from "react";
import { audienceAction, createCampaignAction, type ComposeState } from "../actions";
import { btn, cx } from "@/components/ui";
import { SEGMENT_TYPES, type SegmentType } from "@/features/campaigns/model";
import { useI18n } from "@/lib/i18n/client";

const input = "min-h-12 w-full rounded-2xl border border-night-700 bg-night-950 px-4 focus:border-cyan-300 focus:outline-none";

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
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => setState(await createCampaignAction({ subject, body, cta_label: ctaLabel, cta_url: ctaUrl, segment })));
        }}
      >
        <fieldset>
          <legend className="mb-1.5 font-semibold">{t("لمين؟ (الشريحة)")}</legend>
          <select value={type} onChange={(e) => setType(e.target.value as SegmentType)} className={input}>
            {(Object.keys(SEGMENT_TYPES) as SegmentType[]).filter((k) => k !== "non_actors").map((k) => (
              <option key={k} value={k}>{t(SEGMENT_TYPES[k])}</option>
            ))}
          </select>
          {type === "event_attendees" && (
            <select value={eventId} onChange={(e) => setEventId(e.target.value)} className={cx(input, "mt-2")} aria-label={t("الفعالية")}>
              {events.map((ev) => <option key={ev.id} value={ev.id}>{ev.title}</option>)}
            </select>
          )}
          {type === "plan" && (
            <select value={plan} onChange={(e) => setPlan(e.target.value)} className={cx(input, "mt-2")} aria-label={t("نوع العضوية")}>
              {plans.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}
            </select>
          )}
          <p className="mt-2 rounded-2xl bg-night-950 p-3 text-sm" role="status">
            {count === null ? t("جاري حساب المستلمين…") : "error" in count ? t(count.error) : (
              <>
                <b className="font-latin text-lg text-cyan-300">{count.total}</b> {t("مستلم")}
                {count.demo > 0 && <span className="text-mist"> · {t("منهم {n} عنوان تجريبي لن يُرسل له", { n: count.demo })}</span>}
              </>
            )}
          </p>
        </fieldset>
        <label className="block">
          <span className="mb-1.5 block font-semibold">{t("العنوان|subject")}</span>
          <input value={subject} onChange={(e) => setSubject(e.target.value)} className={input} placeholder={t("مثال: ندعوك لملتقى تجربة العميل")} />
          {err.subject && <span role="alert" className="text-sm text-coral-400">{t(err.subject)}</span>}
        </label>
        <label className="block">
          <span className="mb-1.5 block font-semibold">{t("نص الرسالة")}</span>
          <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={7} className={cx(input, "py-3")} placeholder={t("اكتب الرسالة بالعربي. سطر فاضي = فقرة جديدة.")} />
          {err.body && <span role="alert" className="text-sm text-coral-400">{t(err.body)}</span>}
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block font-semibold">{t("نص الزر (اختياري)")}</span>
            <input value={ctaLabel} onChange={(e) => setCtaLabel(e.target.value)} className={input} placeholder={t("سجّل الآن")} />
            {err.cta_label && <span role="alert" className="text-sm text-coral-400">{t(err.cta_label)}</span>}
          </label>
          <label className="block">
            <span className="mb-1.5 block font-semibold">{t("رابط الزر")}</span>
            <input value={ctaUrl} onChange={(e) => setCtaUrl(e.target.value)} dir="ltr" className={cx(input, "text-start")} placeholder="https://" />
            {err.cta_url && <span role="alert" className="text-sm text-coral-400">{t(err.cta_url)}</span>}
          </label>
        </div>
        <p className="text-sm text-mist">{t("نقيس «التفاعل» بالضغط على الزر؛ تقدر بعدها تعيد الإرسال لمن لم يتفاعل.")}</p>
        {state.error && <p role="alert" className="rounded-2xl bg-rose-50 p-3 text-rose-800">{t(state.error === "العنوان قصير" ? "العنوان قصير|subject" : state.error)}</p>}
        <button className={cx(btn.primary, "w-full")} disabled={pending}>{pending ? t("جاري الحفظ…") : t("حفظ ومراجعة قبل الإرسال")}</button>
      </form>
      <div>
        <p className="mb-2 text-sm text-mist">{t("معاينة")}</p>
        <div className="rounded-3xl bg-snow p-6 text-ink">
          <p className="text-xs text-slate-ink">{t("العنوان: {subject}", { subject: subject || "—" })}</p>
          {/* Sample greeting from the member-facing email, which is always Arabic. */}
          <p className="mt-4" dir="rtl">أهلاً نورة،</p>
          <div className="mt-2 whitespace-pre-line leading-relaxed" dir="auto">{body || t("نص الرسالة يظهر هنا.")}</div>
          {ctaLabel && <span className="mt-4 inline-block rounded-full bg-indigo-500 px-5 py-2 font-black text-on-accent">{ctaLabel}</span>}
        </div>
      </div>
    </div>
  );
}
