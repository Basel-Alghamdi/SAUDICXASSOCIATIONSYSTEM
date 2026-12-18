"use client";

import { Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { runRemindersAction } from "../applications/actions";
import { btn, cx } from "@/components/ui";
import { useI18n } from "@/lib/i18n/client";

/** Design v2: a compact pill in the page header; the result shows in a toast so the header never changes size. */
export function RemindersButton({ lastRun }: { lastRun: string | null }) {
  const { t } = useI18n();
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    if (!msg) return;
    const id = setTimeout(() => setMsg(null), 10000);
    return () => clearTimeout(id);
  }, [msg]);

  return (
    <>
    <div
      className="flex h-10 max-w-full items-center gap-3 rounded-lg border border-line bg-surface pe-1.5 ps-3.5"
      title={t("تُرسل تلقائياً كل يوم للعضويات التي تنتهي خلال ٣٠ يوماً.")}
    >
      <Check aria-hidden className="size-4 shrink-0 text-success-dot" strokeWidth={2} />
      <span className="min-w-0 truncate text-[13px] text-fg-2">
        {t("تذكيرات التجديد تلقائية")}
        {lastRun ? <span className="num"> · {t("آخر تشغيل: {date}", { date: lastRun })}</span> : null}
      </span>
      <button
        type="button"
        className={cx(btn.ghost, btn.sm, "h-[30px] px-2.5")}
        disabled={pending}
        aria-busy={pending || undefined}
        onClick={() =>
          start(async () => {
            const r = await runRemindersAction();
            setMsg(
              r.ok
                ? t("تم: {sent} أُرسلت، {mocked} تجريبية (بيانات تجريبية)، {failed} تعذّرت — من {checked} عضوية تنتهي قريباً.", { sent: r.run.sent, mocked: r.run.mocked, failed: r.run.failed, checked: r.run.checked })
                : t(r.error),
            );
            router.refresh();
          })
        }
      >
        {/* The hidden part names what runs (screen readers, and «مدار» asks before pressing it). */}
        <span className="sr-only">{t("تذكيرات التجديد")}: </span>
        {t("شغّلها الآن")}
      </button>
    </div>
    {msg && (
      <p role="status" className="toast fixed inset-x-4 bottom-24 z-50 mx-auto w-fit max-w-[560px] py-3 lg:bottom-6">
        {msg}
      </p>
    )}
    </>
  );
}
