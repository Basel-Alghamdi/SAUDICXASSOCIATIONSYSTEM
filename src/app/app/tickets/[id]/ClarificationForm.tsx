"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { answerClarificationAction } from "../actions";
import { btn } from "@/components/ui";
import { useI18n } from "@/lib/i18n/client";

export function ClarificationForm({ ticketId, question }: { ticketId: string; question: string }) {
  const router = useRouter();
  const { t } = useI18n();
  const [answer, setAnswer] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
      <h2 className="text-lg font-bold text-amber-950">{t("نحتاج توضيح بسيط منك")}</h2>
      <p className="mt-2 text-lg leading-relaxed">{question}</p>
      <textarea
        value={answer}
        onChange={(e) => setAnswer(e.target.value)}
        rows={3}
        maxLength={2000}
        placeholder={t("اكتب جوابك هنا")}
        className="mt-3 w-full rounded-xl border border-amber-300 bg-white p-3 text-base focus:border-brand-600 focus:outline-none"
      />
      <button
        className={`${btn.primary} mt-3 w-full`}
        disabled={pending || answer.trim().length < 2}
        onClick={() =>
          start(async () => {
            const res = await answerClarificationAction(ticketId, answer);
            setMsg(res.ok ? { ok: true, text: res.message ?? "تم" } : { ok: false, text: res.error });
            router.refresh();
          })
        }
      >
        {pending ? t("جاري الإرسال…") : t("إرسال الجواب")}
      </button>
      {msg && <p role={msg.ok ? "status" : "alert"} className={msg.ok ? "mt-2 text-emerald-800" : "mt-2 text-rose-800"}>{t(msg.text)}</p>}
    </div>
  );
}
