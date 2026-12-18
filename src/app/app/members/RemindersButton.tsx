"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { runRemindersAction } from "../applications/actions";
import { btn } from "@/components/ui";
import { useI18n } from "@/lib/i18n/client";

export function RemindersButton({ lastRun }: { lastRun: string | null }) {
  const { t } = useI18n();
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-semibold">{t("تذكيرات التجديد")}</p>
          <p className="text-sm text-slate-500">{t("تُرسل تلقائياً كل يوم للعضويات التي تنتهي خلال ٣٠ يوماً.")}{lastRun ? " " + t("آخر تشغيل: {date}", { date: lastRun }) : ""}</p>
        </div>
        <button
          className={btn.secondary}
          disabled={pending}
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
          {pending ? t("جاري التشغيل…") : t("شغّل التذكيرات الآن")}
        </button>
      </div>
      {msg && <p role="status" className="mt-2 text-slate-700">{msg}</p>}
    </div>
  );
}
