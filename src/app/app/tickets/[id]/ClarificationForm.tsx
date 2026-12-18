"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { answerClarificationAction } from "../actions";
import { btn, cx } from "@/components/ui";
import { useI18n } from "@/lib/i18n/client";

export function ClarificationForm({ ticketId, question }: { ticketId: string; question: string }) {
  const router = useRouter();
  const { t } = useI18n();
  const [answer, setAnswer] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <section className="card card__body flex flex-col gap-3">
      <h2 className="card__title">{t("نحتاج توضيح بسيط منك")}</h2>
      <p className="rounded-[10px] bg-warning-bg px-4 py-3.5 text-[15px] leading-[26px]">{question}</p>
      <label className="field">
        <span className="sr-only">{t("اكتب جوابك هنا")}</span>
        <textarea
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          rows={3}
          maxLength={2000}
          placeholder={t("اكتب جوابك هنا")}
          className="input"
        />
        <span role={msg ? (msg.ok ? "status" : "alert") : undefined} className={cx("field__help", msg && !msg.ok && "field__help--error", msg?.ok && "text-success-fg")}>
          {msg ? t(msg.text) : "\u00a0"}
        </span>
      </label>
      <button
        className={cx(btn.primary, "min-w-32 self-start")}
        disabled={answer.trim().length < 2 && !pending}
        aria-busy={pending}
        onClick={() =>
          !pending &&
          start(async () => {
            const res = await answerClarificationAction(ticketId, answer);
            setMsg(res.ok ? { ok: true, text: res.message ?? "تم" } : { ok: false, text: res.error });
            router.refresh();
          })
        }
      >
        {t("إرسال الجواب")}
      </button>
    </section>
  );
}
