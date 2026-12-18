"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveTemplateAction } from "@/app/app/events/actions";
import { btn, cx } from "@/components/ui";
import { CertificatePreview } from "@/features/certificates/CertificatePreview";
import type { CertificateData, CertificateTemplate } from "@/features/certificates/template";
import { useI18n } from "@/lib/i18n/client";

// Labels are Arabic keys, shown through t().
const FIELDS: [keyof CertificateTemplate, string][] = [
  ["title", "عنوان الشهادة"],
  ["logo_text", "نص الشعار"],
  ["association", "اسم الجمعية"],
  ["signatory_name", "اسم المعتمِد (التوقيع)"],
  ["signatory_title", "صفة المعتمِد"],
];

export function TemplateEditor({ initial, sample }: { initial: CertificateTemplate; sample: CertificateData }) {
  const { t } = useI18n();
  const [tpl, setTpl] = useState(initial);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const r = await saveTemplateAction(tpl);
            setMsg(r.ok ? { ok: true, text: r.message ?? "تم" } : { ok: false, text: r.error });
            router.refresh();
          });
        }}
      >
        {FIELDS.map(([k, label]) => (
          <label key={k} className="block">
            <span className="mb-1.5 block font-semibold">{t(label)}</span>
            <input value={tpl[k]} onChange={(e) => setTpl({ ...tpl, [k]: e.target.value })} className="min-h-12 w-full rounded-2xl border border-night-700 bg-night-950 px-4 focus:border-cyan-300 focus:outline-none" />
          </label>
        ))}
        {msg && <p role="status" className={cx("rounded-2xl p-3", msg.ok ? "bg-emerald-50 text-emerald-900" : "bg-rose-50 text-rose-800")}>{t(msg.text)}</p>}
        <button className={cx(btn.primary, "w-full")} disabled={pending}>{pending ? t("جاري الحفظ…") : t("حفظ القالب")}</button>
        <a href="/app/settings/certificate/sample" target="_blank" className={cx(btn.secondary, "w-full")}>{t("نموذج PDF (القالب المحفوظ)")}</a>
      </form>
      <div>
        <p className="mb-2 text-sm text-mist">{t("معاينة مباشرة")}</p>
        <CertificatePreview t={tpl} d={sample} />
      </div>
    </div>
  );
}
