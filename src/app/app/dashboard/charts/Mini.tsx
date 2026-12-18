// The small visuals on the dashboard's stat cards (no hooks: server components render them).
// One hue each, chart tokens only; the card's number and context line carry the meaning, so these are aria-hidden.
import { cx } from "@/components/ui";
import { buildSeries } from "./chart-utils";

const SEGMENT = ["bg-chart-line", "bg-chart-2", "bg-chart-other"];

/** A thin stacked bar (e.g. active members by type): the first part at the inline-start side. */
export function MiniStack({ parts }: { parts: number[] }) {
  const total = parts.reduce((s, v) => s + v, 0);
  return (
    <div aria-hidden className="flex h-2 w-[90px] gap-0.5 overflow-hidden rounded-full bg-chart-track">
      {total > 0 &&
        parts.map((v, i) =>
          v > 0 ? <span key={i} className={cx("h-full first:rounded-s-full last:rounded-e-full", SEGMENT[Math.min(i, SEGMENT.length - 1)])} style={{ width: `${(v / total) * 100}%` }} /> : null,
        )}
    </div>
  );
}

/** A smooth sparkline with a light area. null values (e.g. a month with no events) break the line. */
export function Sparkline({ values, max, rtl, id }: { values: (number | null)[]; max?: number; rtl: boolean; id: string }) {
  const top = max ?? Math.max(0, ...values.map((v) => v ?? 0));
  const s = buildSeries(values, top, 80, 40, rtl);
  return (
    <svg aria-hidden viewBox="0 0 80 40" className="-ms-1 block h-10 w-20 overflow-visible">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: "var(--chart-fill)", stopOpacity: 0.25 }} />
          <stop offset="1" style={{ stopColor: "var(--chart-fill)", stopOpacity: 0 }} />
        </linearGradient>
      </defs>
      {s.areas.map((d, i) => (
        <path key={`a${i}`} d={d} fill={`url(#${id})`} />
      ))}
      {s.lines.map((d, i) => (
        <path key={`l${i}`} d={d} fill="none" className="stroke-chart-line" strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" />
      ))}
    </svg>
  );
}

/** A progress ring (0–100). An empty track when there's no value yet. */
export function Ring({ value }: { value: number | null }) {
  const r = 17;
  const c = 2 * Math.PI * r;
  const v = value === null ? 0 : Math.min(Math.max(value, 0), 100);
  return (
    <svg aria-hidden viewBox="0 0 44 44" className="block size-11 -rotate-90">
      <circle cx="22" cy="22" r={r} fill="none" className="stroke-chart-track" strokeWidth={5} />
      {v > 0 && <circle cx="22" cy="22" r={r} fill="none" className="stroke-chart-line" strokeWidth={5} strokeLinecap="round" strokeDasharray={`${(v / 100) * c} ${c}`} />}
    </svg>
  );
}
