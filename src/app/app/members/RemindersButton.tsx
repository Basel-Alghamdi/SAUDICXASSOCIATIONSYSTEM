"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { runRemindersAction } from "../applications/actions";
import { btn } from "@/components/ui";

export function RemindersButton({ lastRun }: { lastRun: string | null }) {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-semibold">تذكيرات التجديد</p>
          <p className="text-sm text-slate-500">تُرسل تلقائياً كل يوم للعضويات التي تنتهي خلال ٣٠ يوماً.{lastRun ? ` آخر تشغيل: ${lastRun}` : ""}</p>
        </div>
        <button
          className={btn.secondary}
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await runRemindersAction();
              setMsg(r.ok ? `تم: ${r.run.sent} أُرسلت، ${r.run.mocked} تجريبية (بيانات تجريبية)، ${r.run.failed} تعذّرت — من ${r.run.checked} عضوية تنتهي قريباً.` : r.error);
              router.refresh();
            })
          }
        >
          {pending ? "جاري التشغيل…" : "شغّل التذكيرات الآن"}
        </button>
      </div>
      {msg && <p role="status" className="mt-2 text-slate-700">{msg}</p>}
    </div>
  );
}
