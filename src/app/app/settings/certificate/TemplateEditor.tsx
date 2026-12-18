"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, CircleAlert, CircleCheck, Download, IdCard } from "lucide-react";
import { saveTemplateAction } from "@/app/app/events/actions";
import { Badge, Card, Field, PageHeader, btn, cx } from "@/components/ui";
import { CertificatePreview } from "@/features/certificates/CertificatePreview";
import { DESIGNS, DESIGN_NAMES, type CertificateData, type CertificateDesign, type CertificateTemplate, isSavedTemplate } from "@/features/certificates/template";
import { useI18n } from "@/lib/i18n/client";

// Labels are Arabic keys, shown through t(). The association's logo itself is fixed (read-only row after the title).
const FIELDS: [Exclude<keyof CertificateTemplate, "design">, string][] = [
  ["title", "عنوان الشهادة"],
  ["logo_text", "نص الشعار"],
  ["association", "اسم الجمعية"],
  ["signatory_name", "اسم المعتمِد (التوقيع)"],
  ["signatory_title", "صفة المعتمِد"],
];

/**
 * Design v2 (screen 12): the whole page is one form, so «حفظ القالب» in the header stays its submit button.
 * Two cards in one row with the same top and height: the template fields and the live preview.
 */
export function TemplateEditor({ initial, sample }: { initial: CertificateTemplate; sample: CertificateData }) {
  const { t } = useI18n();
  const [tpl, setTpl] = useState(initial);
  // The template as last stored: the badge above the preview says whether the edits on screen are saved.
  const [saved, setSaved] = useState(initial);
  const isSaved = isSavedTemplate(tpl, saved);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  const designAt = DESIGNS.indexOf(tpl.design);
  const setDesign = (design: CertificateDesign) => setTpl({ ...tpl, design });
  const step = (by: number) => setDesign(DESIGNS[(designAt + by + DESIGNS.length) % DESIGNS.length]);

  const input = (k: Exclude<keyof CertificateTemplate, "design">, label: string) => (
    <Field key={k} label={t(label)}>
      <input name={k} value={tpl[k]} onChange={(e) => setTpl({ ...tpl, [k]: e.target.value })} className="input" />
    </Field>
  );

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (pending) return;
        start(async () => {
          const r = await saveTemplateAction(tpl);
          if (r.ok) setSaved(tpl);
          setMsg(r.ok ? { ok: true, text: r.message ?? "تم" } : { ok: false, text: r.error });
          router.refresh();
        });
      }}
    >
      <PageHeader
        title={t("قالب الشهادة")}
        subtitle={t("يُطبّق على الشهادات الجديدة. الشهادات الصادرة تبقى كما هي.")}
        action={
          <>
            <Link href="/app/settings/certificate/member-card" className={btn.secondary}>
              <IdCard aria-hidden className="size-4" strokeWidth={1.75} />
              {t("قالب المنتسب")}
            </Link>
            <a href="/app/settings/certificate/sample" target="_blank" rel="noopener" title={t("نموذج PDF (القالب المحفوظ)")} className={btn.secondary}>
              {t("نموذج PDF")}
              <Download aria-hidden className="size-4" strokeWidth={1.75} />
            </a>
            <button type="submit" className={btn.primary} aria-busy={pending || undefined}>
              {t("حفظ القالب")}
            </button>
          </>
        }
      />

      <div className="grid items-stretch gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <Card title={t("بيانات القالب")} className="flex flex-col">
          {input(...FIELDS[0])}
          <div className="field">
            <span className="field__label">{t("الشعار")}</span>
            <div className="flex h-14 items-center gap-3 rounded-lg border border-line-input px-2">
              <span className="grid h-10 shrink-0 place-items-center rounded-md bg-subtle px-2">
                <span role="img" aria-label={t("شعار الجمعية")} className="cx-logo h-7" />
              </span>
              <span className="text-sm font-medium">{t("شعار الجمعية")}</span>
            </div>
            <span className="field__help">{"\u00a0"}</span>
          </div>
          {FIELDS.slice(1).map(([k, label]) => input(k, label))}
          <p
            role={msg && !msg.ok ? "alert" : "status"}
            className={cx("mt-auto flex min-h-5 items-center gap-1.5 text-[13px] leading-5", msg?.ok ? "text-success-fg" : "text-danger-fg")}
          >
            {msg && (msg.ok ? <CircleCheck aria-hidden className="size-4 shrink-0" strokeWidth={1.75} /> : <CircleAlert aria-hidden className="size-4 shrink-0" strokeWidth={1.75} />)}
            {msg && t(msg.text)}
          </p>
        </Card>

        <Card
          title={t("معاينة مباشرة")}
          action={<span className="text-[13px] text-fg-3">{t("اسم العضو والفعالية مثال")}</span>}
          className="flex flex-col"
        >
          {/* Design switcher: step through the designs, or pick one from the thumbnails below. */}
          <div className="mb-3 flex items-center justify-between gap-2">
            <button type="button" onClick={() => step(-1)} aria-label={t("التصميم السابق")} className={cx(btn.ghost, btn.sm)}>
              <ChevronRight aria-hidden className="size-4 [&:dir(ltr)]:-scale-x-100" strokeWidth={1.75} />
            </button>
            <p className="text-sm" aria-live="polite">
              <span className="font-semibold">{t(DESIGN_NAMES[tpl.design])}</span>
              <span className="ms-2 text-fg-3">{t("{n} من {total}", { n: designAt + 1, total: DESIGNS.length })}</span>
            </p>
            <button type="button" onClick={() => step(1)} aria-label={t("التصميم التالي")} className={cx(btn.ghost, btn.sm)}>
              <ChevronLeft aria-hidden className="size-4 [&:dir(ltr)]:-scale-x-100" strokeWidth={1.75} />
            </button>
          </div>
          <div className="mb-2 flex justify-center">
            <Badge tone={isSaved ? "success" : "warning"}>{isSaved ? t("محفوظ") : t("غير محفوظ")}</Badge>
          </div>
          <div className="rounded-lg border border-line bg-subtle p-4">
            <CertificatePreview t={tpl} d={sample} />
          </div>
          <fieldset className="mt-4">
            <legend className="field__label mb-2">{t("التصميم")}</legend>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {DESIGNS.map((id) => (
                <label
                  key={id}
                  className={cx(
                    "cursor-pointer rounded-lg border p-1.5 text-center text-[13px] transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-500",
                    tpl.design === id ? "border-brand-500 bg-brand-subtle font-semibold text-fg-brand" : "border-line text-fg-2 hover:border-line-strong",
                  )}
                >
                  <input type="radio" name="design" value={id} checked={tpl.design === id} onChange={() => setDesign(id)} className="sr-only" />
                  <span aria-hidden className="pointer-events-none block">
                    <CertificatePreview t={{ ...tpl, design: id }} d={sample} />
                  </span>
                  <span className="mt-1.5 block">{t(DESIGN_NAMES[id])}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </Card>
      </div>
    </form>
  );
}
