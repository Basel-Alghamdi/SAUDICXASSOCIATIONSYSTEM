"use client";

import { Info, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { btn, cx } from "@/components/ui";
import { FACTOR_LABELS, WEIGHTS } from "@/features/monitoring/risk";
import { useI18n } from "@/lib/i18n/client";

/** «كيف نحسب الاحتمال؟»: the fixed weights, in a side panel (nothing expands in the page). */
export function HowWeScore() {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const close = () => {
    setOpen(false);
    opener.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      opener.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button ref={opener} type="button" className={btn.ghost} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
        <Info aria-hidden className="size-4" strokeWidth={1.75} />
        {t("كيف نحسب الاحتمال؟")}
      </button>
      {open && (
        <>
          <div aria-hidden className="fixed inset-0 z-40 bg-black/40" onClick={close} />
          <div role="dialog" aria-modal="true" aria-labelledby="how-title" className="side-panel flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3">
              <h2 id="how-title" className="card__title">{t("كيف نحسب الاحتمال؟")}</h2>
              <button type="button" onClick={close} autoFocus aria-label={t("إغلاق")} className={cx(btn.ghost, btn.sm, "w-8 px-0 text-fg-2")}>
                <X aria-hidden className="size-4" strokeWidth={1.75} />
              </button>
            </div>
            <p className="text-sm text-fg-2">{t("قواعد واضحة بأوزان ثابتة (المجموع 100). لا يوجد صندوق أسود: كل نقطة لها سبب مكتوب.")}</p>
            <ul className="card divide-y divide-line">
              {(Object.keys(WEIGHTS) as (keyof typeof WEIGHTS)[]).map((k) => (
                <li key={k} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                  <span>{t(FACTOR_LABELS[k])}</span>
                  <span className="num font-semibold">{WEIGHTS[k]}</span>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </>
  );
}
