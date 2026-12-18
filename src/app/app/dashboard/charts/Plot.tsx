// Chart building blocks for the dashboard (inline SVG + HTML overlays, no hooks, so server and client
// components can both use them). One hue per chart, chart tokens only, hover tooltips via CSS.
import type { ReactNode } from "react";
import { cx } from "@/components/ui";
import { buildSeries, edgeShift, labelEvery } from "./chart-utils";

/** Section card used by the charts: 24px padding, 18px title, a short description, optional actions. */
export function ChartCard({ title, sub, action, className, children }: { title: string; sub?: ReactNode; action?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={cx("card flex min-w-0 flex-col gap-2 p-6", className)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="text-lg font-semibold leading-7 text-fg">{title}</h2>
          {sub && <p className="text-[13px] leading-5 text-fg-3">{sub}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Y-axis labels (top, middle, 0) on the inline-start side, the plot, and the x labels under it. */
export function ChartFrame({ yLabels, axisClass, heightClass, xLabels, children }: { yLabels: [string, string, string]; axisClass: string; heightClass: string; xLabels: ReactNode; children: ReactNode }) {
  return (
    <div className={cx("grid gap-3 pt-9", axisClass)}>
      <div aria-hidden className={cx("num relative whitespace-nowrap text-xs text-fg-3", heightClass)}>
        <span className="absolute -top-2 start-0">{yLabels[0]}</span>
        <span className="absolute start-0 top-1/2 -translate-y-1/2">{yLabels[1]}</span>
        <span className="absolute -bottom-2 start-0">{yLabels[2]}</span>
      </div>
      <div className="flex min-w-0 flex-col gap-3">
        <div className={cx("relative", heightClass)}>{children}</div>
        {xLabels}
      </div>
    </div>
  );
}

/** Dashed grid at the top and middle, a solid baseline. */
function Grid({ middle = true }: { middle?: boolean }) {
  return (
    <>
      <div className="absolute inset-x-0 top-0 border-t border-dashed border-chart-grid" />
      {middle && <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-chart-grid" />}
      <div className="absolute inset-x-0 bottom-0 border-t border-chart-axis" />
    </>
  );
}

/** Dashed reference line (e.g. the average) with a small label on the inline-start side. */
function Reference({ topPct, label }: { topPct: number; label: string }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 z-[1] border-t-[1.5px] border-dashed border-chart-ref" style={{ top: `${topPct}%` }}>
      <span className="num absolute start-0 -top-[22px] whitespace-nowrap bg-surface px-1 text-xs text-fg-2">{label}</span>
    </div>
  );
}

const TIP = "num pointer-events-none absolute z-[2] whitespace-nowrap rounded-lg bg-inverse px-2.5 py-2 text-xs font-medium leading-none text-surface opacity-0 transition-opacity duration-150 group-hover:opacity-100 motion-reduce:transition-none";

/** X labels positioned under each point of a line chart (every k-th one when there are many). */
export function PointLabels({ labels, rtl, max }: { labels: string[]; rtl: boolean; max: number }) {
  const n = labels.length;
  const every = labelEvery(n, max);
  return (
    <div aria-hidden className="relative h-[18px]">
      {labels.map((l, i) => {
        if (i % every) return null;
        const pct = n > 1 ? ((rtl ? n - 1 - i : i) / (n - 1)) * 100 : 50;
        return (
          <span key={i} className="absolute -translate-x-1/2 whitespace-nowrap text-xs text-fg-3" style={{ left: `${pct}%` }}>
            {l}
          </span>
        );
      })}
    </div>
  );
}

/**
 * A smooth (monotone) line with a gradient area. Months with no value (null) leave a gap.
 * `tips` is the hover text of each point; `annotation` marks one point (the peak or the total).
 */
export function LinePlot({
  values,
  max,
  rtl,
  height,
  gradientId,
  tips,
  ariaLabel,
  areaOpacity = 0.3,
  dots = false,
  annotation,
  reference,
  gapLabel,
}: {
  values: (number | null)[];
  max: number;
  rtl: boolean;
  height: number;
  gradientId: string;
  tips: string[];
  ariaLabel: string;
  areaOpacity?: number;
  dots?: boolean;
  annotation?: { index: number; text: string };
  reference?: { value: number; label: string };
  gapLabel?: string;
}) {
  const s = buildSeries(values, max, 1000, height, rtl);
  const hasData = values.some((v) => v !== null);
  // One "no events" label per run of empty months, under the middle of the run.
  const gaps: number[] = [];
  if (gapLabel && hasData) {
    let start = -1;
    values.forEach((v, i) => {
      if (v === null && start < 0) start = i;
      if (v !== null && start >= 0) {
        gaps.push(Math.floor((start + i - 1) / 2));
        start = -1;
      }
    });
    if (start >= 0) gaps.push(Math.floor((start + values.length - 1) / 2));
  }
  const ann = annotation && s.points[annotation.index];
  return (
    <>
      <Grid />
      {reference && <Reference topPct={(1 - Math.min(reference.value, max) / max) * 100} label={reference.label} />}
      <svg viewBox={`0 0 1000 ${height}`} preserveAspectRatio="none" role="img" aria-label={ariaLabel} className="absolute inset-0 size-full overflow-visible">
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: "var(--chart-fill)", stopOpacity: areaOpacity }} />
            <stop offset="0.7" style={{ stopColor: "var(--chart-fill)", stopOpacity: areaOpacity / 5 }} />
            <stop offset="1" style={{ stopColor: "var(--chart-fill)", stopOpacity: 0 }} />
          </linearGradient>
        </defs>
        {s.areas.map((d, i) => (
          <path key={`a${i}`} d={d} fill={`url(#${gradientId})`} />
        ))}
        {s.lines.map((d, i) => (
          <path key={`l${i}`} d={d} fill="none" className="stroke-chart-line" strokeWidth={2.5} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
        ))}
      </svg>
      {dots &&
        s.points.map((p) =>
          p.topPct === null ? null : (
            <span key={p.index} aria-hidden className="absolute size-[7px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-chart-line bg-surface" style={{ left: `${p.leftPct}%`, top: `${p.topPct}%` }} />
          ),
        )}
      {gaps.map((i) => (
        <span key={`g${i}`} aria-hidden className="absolute bottom-2 -translate-x-1/2 whitespace-nowrap text-[11px] text-fg-3" style={{ left: `${s.points[i].leftPct}%` }}>
          {gapLabel}
        </span>
      ))}
      {ann && ann.topPct !== null && (
        <div aria-hidden className="pointer-events-none absolute size-0" style={{ left: `${ann.leftPct}%`, top: `${ann.topPct}%` }}>
          <span className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-chart-line ring-4 ring-chart-line/20" />
          <span className={cx("num absolute bottom-3 left-0 whitespace-nowrap rounded-md bg-surface px-1.5 py-0.5 text-xs font-semibold text-fg ring-1 ring-line", edgeShift(ann.leftPct))}>{annotation.text}</span>
        </div>
      )}
      {s.points.map((p) => (
        <div key={`h${p.index}`} className="group absolute inset-y-0 z-[3]" style={{ left: `${p.leftPct - s.stepPct / 2}%`, width: `${s.stepPct}%` }}>
          <span className="absolute inset-y-0 left-1/2 border-l border-dashed border-line-input opacity-0 group-hover:opacity-100" />
          {p.topPct !== null && (
            <span className="absolute left-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-[2.5px] border-chart-line bg-surface opacity-0 group-hover:opacity-100" style={{ top: `${p.topPct}%` }} />
          )}
          <span className={cx(TIP, "bottom-full left-1/2 mb-2", edgeShift(p.leftPct))}>{tips[p.index]}</span>
        </div>
      ))}
    </>
  );
}

/** Thin bars (14px, fully rounded tops). The highest one is highlighted and labelled; a dashed average line. */
export function BarPlot({ values, max, tips, ariaLabel, peak, reference, rtl = false }: { values: number[]; max: number; tips: string[]; ariaLabel: string; peak: number; reference?: { value: number; label: string }; rtl?: boolean }) {
  return (
    <>
      <Grid middle={false} />
      <div role="img" aria-label={ariaLabel} className="absolute inset-0 flex">
        {values.map((v, i) => {
          const h = (Math.min(v, max) / max) * 100;
          return (
            <div key={i} className="group relative flex flex-1 items-end justify-center">
              {v > 0 && (
                <div
                  className={cx("w-3.5 rounded-t-full rounded-b-[3px] transition-colors duration-150 motion-reduce:transition-none", i === peak ? "bg-chart-bar-hi" : "bg-chart-bar group-hover:bg-chart-bar-hi")}
                  style={{ height: `${h}%` }}
                />
              )}
              {i === peak && (
                <span aria-hidden className="num absolute left-1/2 -translate-x-1/2 text-xs font-semibold text-fg" style={{ bottom: `calc(${h}% + 6px)` }}>
                  {v}
                </span>
              )}
              <span aria-hidden className={cx(TIP, "-top-9 left-1/2", edgeShift(rtl ? 100 - ((i + 0.5) / values.length) * 100 : ((i + 0.5) / values.length) * 100))}>
                {tips[i]}
              </span>
            </div>
          );
        })}
      </div>
      {reference && <Reference topPct={(1 - Math.min(reference.value, max) / max) * 100} label={reference.label} />}
    </>
  );
}

/** X labels under a bar chart: one per column (flex follows the page direction). */
export function ColumnLabels({ labels, max }: { labels: string[]; max: number }) {
  const every = labelEvery(labels.length, max);
  return (
    <div aria-hidden className="flex">
      {labels.map((l, i) => (
        <span key={i} className="flex-1 whitespace-nowrap text-center text-xs text-fg-3">
          {i % every ? "" : l}
        </span>
      ))}
    </div>
  );
}
