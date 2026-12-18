// Small, dependency-free SVG charts in the Madar design system. One series each (no legend needed),
// thin bars with 4px rounded tops on the baseline, recessive grid, hover tooltip per bar (<title>).

type Tone = "cyan" | "violet" | "mint";
// Theme variables, so charts follow light/dark mode.
const FILL: Record<Tone, string> = { cyan: "var(--color-indigo-500)", violet: "var(--color-violet-300)", mint: "var(--color-mint-300)" };

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  return Math.ceil(v / p / (v / p > 5 ? 2 : 1)) * p * (v / p > 5 ? 2 : 1);
}

export function BarChart({ labels, values, format, tone = "cyan", title, max }: { labels: string[]; values: (number | null)[]; format: (n: number) => string; tone?: Tone; title: string; max?: number }) {
  const W = 460;
  const H = 220;
  const padL = 8;
  const padR = 52;
  const padT = 12;
  const padB = 30;
  const n = Math.max(values.length, 1);
  const top = max ?? niceMax(Math.max(0, ...values.map((v) => v ?? 0)));
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const slot = plotW / n;
  const bw = Math.max(4, Math.min(28, slot - 6));
  const y = (v: number) => padT + plotH - (v / top) * plotH;
  const ticks = [0, top / 2, top];
  const every = Math.ceil(n / 6);
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title} className="h-auto w-full" style={{ direction: "ltr" }}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} style={{ stroke: "var(--color-slate-200)" }} strokeWidth={1} />
            <text x={W - padR + 6} y={y(t) + 4} fontSize={14} style={{ fill: "var(--color-slate-500)" }}>{format(t)}</text>
          </g>
        ))}
        {values.map((v, i) => {
          // RTL reading order: first month on the right.
          const x = padL + plotW - (i + 1) * slot + (slot - bw) / 2;
          const val = v ?? 0;
          const h = Math.max(0, padT + plotH - y(val));
          return (
            <g key={i}>
              <rect x={x - (slot - bw) / 2} y={padT} width={slot} height={plotH} fill="transparent">
                <title>{`${labels[i]}: ${v === null ? "—" : format(val)}`}</title>
              </rect>
              {h > 0 && (
                <path
                  d={`M${x},${padT + plotH} V${padT + plotH - h + Math.min(4, h)} Q${x},${padT + plotH - h} ${x + Math.min(4, bw / 2)},${padT + plotH - h} H${x + bw - Math.min(4, bw / 2)} Q${x + bw},${padT + plotH - h} ${x + bw},${padT + plotH - h + Math.min(4, h)} V${padT + plotH} Z`}
                  style={{ fill: FILL[tone] }}
                  pointerEvents="none"
                />
              )}
              {i % every === 0 && (
                <text x={x + bw / 2} y={H - 8} fontSize={14} style={{ fill: "var(--color-slate-500)" }} textAnchor="middle">{labels[i]}</text>
              )}
            </g>
          );
        })}
        <line x1={padL} x2={W - padR} y1={padT + plotH} y2={padT + plotH} style={{ stroke: "var(--color-slate-300)" }} strokeWidth={1} />
      </svg>
    </figure>
  );
}

/** Horizontal bars for a ranked breakdown (one hue; value labels in text ink). */
export function HBars({ rows, tone = "violet" }: { rows: { name: string; count: number }[]; tone?: Tone }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => (
        <li key={r.name} title={`${r.name}: ${r.count}`}>
          <div className="mb-1 flex justify-between text-sm">
            <span>{r.name}</span>
            <span className="font-latin font-black tabular-nums">{r.count}</span>
          </div>
          <div className="h-2.5 rounded-full bg-night-700">
            <div className="h-2.5 rounded-full" style={{ width: `${(r.count / max) * 100}%`, background: FILL[tone] }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
