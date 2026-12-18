"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { CircleCheck, Info, TriangleAlert } from "lucide-react";
import { announcementAction, toggleAnnouncementAction, type Result } from "./actions";
import { Field, btn, cx } from "@/components/ui";
import { useI18n } from "@/lib/i18n/client";

type Tone = "info" | "success" | "warning";
const PREVIEW: Record<Tone, { box: string; icon: typeof Info }> = {
  info: { box: "bg-info-bg text-info-fg", icon: Info },
  success: { box: "bg-success-bg text-success-fg", icon: CircleCheck },
  warning: { box: "bg-warning-bg text-warning-fg", icon: TriangleAlert },
};

export function AnnouncementForm() {
  const router = useRouter();
  const { t } = useI18n();
  const [text, setText] = useState("");
  const [tone, setTone] = useState<Tone>("info");
  const [link, setLink] = useState("");
  const [days, setDays] = useState("7");
  const [msg, setMsg] = useState<Result | null>(null);
  const [pending, start] = useTransition();
  const Icon = PREVIEW[tone].icon;
  return (
    <form
      aria-label={t("إعلان داخل المنصة")}
      className="card card__body flex flex-col gap-4"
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
      <Field label={t("نص الإعلان")} help={t("جملة وحدة قصيرة، حتى 300 حرف.")}>
        <input name="text" value={text} onChange={(e) => setText(e.target.value)} maxLength={300} placeholder={t("مثال: التسجيل في ملتقى الشتاء مفتوح الآن")} className="input" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={t("النوع")}>
          <select name="tone" value={tone} onChange={(e) => setTone(e.target.value as Tone)} className="input">
            <option value="info">{t("معلومة")}</option>
            <option value="success">{t("خبر سار")}</option>
            <option value="warning">{t("تنبيه")}</option>
          </select>
        </Field>
        <Field
          label={
            <>
              {t("الرابط")} <span className="font-normal text-fg-3">{t("(اختياري)")}</span>
            </>
          }
        >
          <input name="link" value={link} onChange={(e) => setLink(e.target.value)} dir="ltr" placeholder="https://" className="input text-start" />
        </Field>
        <Field label={t("المدة")}>
          <select name="days" value={days} onChange={(e) => setDays(e.target.value)} className="input">
            <option value="1">{t("يوم")}</option>
            <option value="7">{t("أسبوع")}</option>
            <option value="30">{t("شهر")}</option>
            <option value="">{t("بدون انتهاء")}</option>
          </select>
        </Field>
      </div>

      {/* Live preview of the banner members will see at the top of every page. */}
      <div>
        <p className="mb-2 text-[13px] leading-5 text-fg-3">{t("معاينة")}</p>
        <div aria-hidden className={cx("flex min-h-11 items-center gap-3 rounded-lg px-4 py-2.5", PREVIEW[tone].box)}>
          <Icon className="size-4 shrink-0" strokeWidth={1.75} />
          <span className={cx("min-w-0 flex-1 break-words text-sm", link.trim() && text.trim() && "underline")}>{text.trim() || t("نص الإعلان يظهر هنا")}</span>
        </div>
      </div>

      <div className="-mx-5 -mb-5 flex flex-wrap items-center gap-4 border-t border-line px-5 py-4">
        <button type="submit" className={btn.secondary} disabled={pending || text.trim().length < 3} aria-busy={pending || undefined}>
          {t("نشر الإعلان")}
        </button>
        {msg ? (
          <p role="status" className={cx("text-[13px] leading-5", msg.ok ? "text-success-fg" : "text-danger-fg")}>{t(msg.ok ? msg.message : msg.error)}</p>
        ) : (
          <p className="text-[13px] leading-5 text-fg-3">{t("يظهر لكل المستخدمين طوال المدة المختارة.")}</p>
        )}
      </div>
    </form>
  );
}

export function AnnouncementToggle({ id, active, text }: { id: string; active: boolean; text: string }) {
  const router = useRouter();
  const { t } = useI18n();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className={cx(btn.ghost, btn.sm, "min-w-20")}
      disabled={pending}
      aria-busy={pending || undefined}
      aria-label={active ? t("إيقاف الإعلان: {text}", { text }) : t("تفعيل الإعلان: {text}", { text })}
      onClick={() => start(async () => { await toggleAnnouncementAction(id, !active); router.refresh(); })}
    >
      {active ? t("إيقاف") : t("تفعيل")}
    </button>
  );
}
