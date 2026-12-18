"use client";

import { useRef, useState, type ReactNode } from "react";
import { Table2, X } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { compactSar, cumulative, niceMax, peakIndex, sar } from "./chart-utils";
import { ChartCard, ChartFrame, LinePlot, PointLabels } from "./Plot";


/**
 * Revenue per month as a smooth area chart, with a monthly / cumulative switch, a hover tooltip per month,
 * one annotation (the peak month, or the running total) and «عرض كجدول», which opens the monthly data table
 * in a side panel.
 */
export function RevenueChart({ values, months, monthsLong, table }: { values: number[]; months: string[]; monthsLong: string[]; table: ReactNode }) {
  const { t, locale } = useI18n();
  const [mode, setMode] = useState<"monthly" | "cumulative">("monthly");
  const panel = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);

  const shown = mode === "monthly" ? values : cumulative(values);
  const top = niceMax(Math.max(0, ...shown), true); // whole riyals: an empty range reads 2 / 1 / 0, not 1 / 1 / 0
  const peak = mode === "monthly" ? peakIndex(shown) : shown.length - 1;
  const total = shown[shown.length - 1] ?? 0;
  const annotation =
    peak >= 0 && shown[peak] > 0
      ? { index: peak, text: mode === "monthly" ? `${monthsLong[peak]} · ${compactSar(shown[peak], t)}` : t("المجموع {v}", { v: compactSar(total, t) }) }
      : undefined;
  const ariaLabel =
    mode === "monthly"
      ? peak >= 0
        ? t("منحنى الإيرادات الشهرية، أعلى شهر {month}", { month: monthsLong[peak] })
        : t("منحنى الإيرادات الشهرية")
      : t("منحنى الإيرادات التراكمية، المجموع {v} ريال", { v: sar(total) });

  const close = () => panel.current?.close();

  return (
    <ChartCard
      title={t("الإيرادات")}
      sub={t("مدفوعات مكتملة، بالريال · مرّر على الشهر للتفاصيل")}
      className="flex-[2_1_560px]"
      action={
        <div className="flex flex-wrap items-center gap-2">
          <button ref={opener} type="button" className="btn btn--ghost btn--sm" onClick={() => panel.current?.showModal()}>
            <Table2 size={16} aria-hidden />
            {t("عرض كجدول")}
          </button>
          <div role="tablist" aria-label={t("طريقة العرض")} className="tabs p-[3px]">
            {(["monthly", "cumulative"] as const).map((m) => (
              <button key={m} type="button" role="tab" aria-selected={mode === m} className="tab h-7 text-[13px]" onClick={() => setMode(m)}>
                {m === "monthly" ? t("شهري") : t("تراكمي")}
              </button>
            ))}
          </div>
        </div>
      }
    >
      <ChartFrame
        axisClass="grid-cols-[52px_minmax(0,1fr)]"
        heightClass="h-[210px]"
        yLabels={[compactSar(top, t), compactSar(top / 2, t), "0"]}
        xLabels={<PointLabels labels={months} rtl={locale !== "en"} max={12} />}
      >
        <LinePlot
          values={shown}
          max={top}
          rtl={locale !== "en"}
          height={210}
          gradientId="dash-rev"
          tips={shown.map((v, i) => t("{month} · {n} ريال", { month: monthsLong[i], n: sar(v) }))}
          ariaLabel={ariaLabel}
          annotation={annotation}
        />
      </ChartFrame>

      <dialog
        ref={panel}
        aria-labelledby="dash-table-title"
        className="side-panel m-0 ms-auto h-dvh max-h-none border-y-0 border-e-0 text-fg backdrop:bg-black/30"
        onClose={() => opener.current?.focus()}
        onClick={(e) => {
          // A click on the dimmed backdrop (outside the panel's box) closes it.
          const r = e.currentTarget.getBoundingClientRect();
          if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close();
        }}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 id="dash-table-title" className="text-lg font-semibold leading-7">
            {t("جدول البيانات الشهرية")}
          </h2>
          <button type="button" className="btn btn--ghost btn--sm px-2" aria-label={t("إغلاق")} onClick={close}>
            <X size={18} aria-hidden />
          </button>
        </div>
        {table}
      </dialog>
    </ChartCard>
  );
}
