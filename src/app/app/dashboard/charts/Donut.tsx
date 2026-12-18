// Active members by type: a donut with the total in the middle and a legend list (value and %).
// The two largest types get their own colour; the rest fold into «أخرى», listed in small text.
import { cx } from "@/components/ui";

const TONES = [
  { stroke: "stroke-chart-line", swatch: "bg-chart-line" },
  { stroke: "stroke-chart-2", swatch: "bg-chart-2" },
  { stroke: "stroke-chart-other", swatch: "bg-chart-other" },
];

export type DonutRow = { name: string; count: number; detail?: string };

/** Folds a sorted list into at most 3 rows: the 2 largest, then «أخرى» (only when 2+ types remain). */
export function foldTypes(rows: { name: string; count: number }[], other: string, n: (v: number) => string): DonutRow[] {
  if (rows.length <= 3) return rows;
  const rest = rows.slice(2);
  return [
    ...rows.slice(0, 2),
    {
      name: other,
      count: rest.reduce((s, r) => s + r.count, 0),
      detail: rest.map((r) => `${r.name} ${n(r.count)}`).join(" · "),
    },
  ];
}

export function Donut({ rows, total, centerLabel, ariaLabel, pct }: { rows: DonutRow[]; total: number; centerLabel: string; ariaLabel: string; pct: (v: number) => string }) {
  const r = 70;
  const c = 2 * Math.PI * r;
  const gap = rows.filter((x) => x.count > 0).length > 1 ? 3 : 0;
  let offset = 0;
  const share = (v: number) => (total > 0 ? Math.round((v / total) * 100) : 0);
  return (
    <div className="flex flex-col gap-6">
      <div className="relative mx-auto size-[168px]">
        <svg viewBox="0 0 168 168" role="img" aria-label={ariaLabel} className="size-full -rotate-90">
          <circle cx="84" cy="84" r={r} fill="none" className="stroke-chart-track" strokeWidth={20} />
          {total > 0 &&
            rows.map((row, i) => {
              const len = (row.count / total) * c;
              const seg = (
                <circle
                  key={row.name}
                  cx="84"
                  cy="84"
                  r={r}
                  fill="none"
                  className={cx(TONES[i].stroke, "transition-opacity duration-150 hover:opacity-80 motion-reduce:transition-none")}
                  strokeWidth={20}
                  strokeDasharray={`${Math.max(len - gap, 0)} ${c}`}
                  strokeDashoffset={-offset}
                >
                  <title>{`${row.name} · ${row.count} (${pct(share(row.count))})`}</title>
                </circle>
              );
              offset += len;
              return row.count > 0 ? seg : null;
            })}
        </svg>
        <div aria-hidden className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="num text-[28px] font-semibold leading-9 text-fg">{total.toLocaleString("en-US")}</span>
          <span className="text-[13px] leading-5 text-fg-3">{centerLabel}</span>
        </div>
      </div>
      <ul className="flex flex-col">
        {rows.map((row, i) => (
          <li key={row.name} className="flex min-h-[41px] items-center gap-3 border-b border-line py-2 text-sm last:border-b-0">
            <span aria-hidden className={cx("size-2.5 shrink-0 rounded-sm", TONES[i].swatch)} />
            <span className="min-w-0 flex-1 truncate text-fg">
              {row.name}
              {row.detail && <span className="ms-2 text-xs text-fg-3">{row.detail}</span>}
            </span>
            <span className="num w-12 text-end font-semibold text-fg">{row.count.toLocaleString("en-US")}</span>
            <span className="num w-10 text-end text-xs text-fg-3">{pct(share(row.count))}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
