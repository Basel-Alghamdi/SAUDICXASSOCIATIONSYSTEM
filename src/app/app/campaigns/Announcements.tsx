"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { announcementAction, toggleAnnouncementAction, type Result } from "./actions";
import { btn, cx } from "@/components/ui";
import { useI18n } from "@/lib/i18n/client";

export function AnnouncementForm() {
  const router = useRouter();
  const { t } = useI18n();
  const [text, setText] = useState("");
  const [tone, setTone] = useState<"info" | "success" | "warning">("info");
  const [link, setLink] = useState("");
  const [days, setDays] = useState("7");
  const [msg, setMsg] = useState<Result | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await announcementAction(text, tone, link, days);
          setMsg(r);
          if (r.ok) setText("");
          router.refresh();
        });
      }}
    >
      <input value={text} onChange={(e) => setText(e.target.value)} maxLength={300} placeholder={t("مثال: التسجيل في ملتقى الشتاء مفتوح الآن")} className="min-h-12 w-full rounded-2xl border border-night-700 bg-night-950 px-4" aria-label={t("نص الإعلان")} />
      <div className="grid gap-2 sm:grid-cols-3">
        <select value={tone} onChange={(e) => setTone(e.target.value as typeof tone)} className="min-h-12 rounded-2xl border border-night-700 bg-night-950 px-3" aria-label={t("النوع")}>
          <option value="info">{t("معلومة")}</option>
          <option value="success">{t("خبر سار")}</option>
          <option value="warning">{t("تنبيه")}</option>
        </select>
        <input value={link} onChange={(e) => setLink(e.target.value)} dir="ltr" placeholder={t("رابط (اختياري)")} className="min-h-12 rounded-2xl border border-night-700 bg-night-950 px-3 text-start" aria-label={t("رابط")} />
        <select value={days} onChange={(e) => setDays(e.target.value)} className="min-h-12 rounded-2xl border border-night-700 bg-night-950 px-3" aria-label={t("المدة")}>
          <option value="1">{t("يوم")}</option>
          <option value="7">{t("أسبوع")}</option>
          <option value="30">{t("شهر")}</option>
          <option value="">{t("بدون انتهاء")}</option>
        </select>
      </div>
      <button className={cx(btn.primary, "w-full sm:w-auto")} disabled={pending || text.trim().length < 3}>{t("نشر الإعلان")}</button>
      {msg && <p role="status" className={cx("rounded-2xl p-3 text-sm", msg.ok ? "bg-emerald-50 text-emerald-900" : "bg-rose-50 text-rose-800")}>{t(msg.ok ? msg.message : msg.error)}</p>}
    </form>
  );
}

export function AnnouncementToggle({ id, active }: { id: string; active: boolean }) {
  const router = useRouter();
  const { t } = useI18n();
  const [pending, start] = useTransition();
  return (
    <button className={btn.ghost} disabled={pending} onClick={() => start(async () => { await toggleAnnouncementAction(id, !active); router.refresh(); })}>
      {active ? t("إيقاف") : t("تفعيل")}
    </button>
  );
}
