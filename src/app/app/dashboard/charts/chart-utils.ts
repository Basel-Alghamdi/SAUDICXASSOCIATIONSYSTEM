// Smooth chart helpers for the dashboard (ported from the design handoff's chart-utils.ts).
// Monotone cubic interpolation (Fritsch–Carlson): smooth curves that never overshoot the data
// (no fake dips below zero, no fake peaks).
import type { T } from "@/lib/i18n";

export type Pt = { x: number; y: number };

export function monotonePath(p: Pt[]): string {
  const n = p.length;
  if (n === 0) return "";
  if (n === 1) return `M${p[0].x.toFixed(1)} ${p[0].y.toFixed(1)}`;
  const dx: number[] = [];
  const m: number[] = [];
  const t: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx[i] = p[i + 1].x - p[i].x;
    m[i] = (p[i + 1].y - p[i].y) / dx[i];
  }
  t[0] = m[0];
  t[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i++) {
    t[i] = m[i - 1] * m[i] <= 0 ? 0 : (3 * (dx[i - 1] + dx[i])) / ((2 * dx[i] + dx[i - 1]) / m[i - 1] + (dx[i] + 2 * dx[i - 1]) / m[i]);
  }
  let d = `M${p[0].x.toFixed(1)} ${p[0].y.toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d += ` C${(p[i].x + h).toFixed(1)} ${(p[i].y + t[i] * h).toFixed(1)} ${(p[i + 1].x - h).toFixed(1)} ${(p[i + 1].y - t[i + 1] * h).toFixed(1)} ${p[i + 1].x.toFixed(1)} ${p[i + 1].y.toFixed(1)}`;
  }
  return d;
}

export type SeriesPoint = { index: number; value: number | null; leftPct: number; topPct: number | null };

/**
 * Line + area paths for a series in an SVG with viewBox "0 0 W H" and preserveAspectRatio="none"
 * (use vector-effect="non-scaling-stroke" on the line).
 * RTL (Arabic): the first value is drawn at the RIGHT edge; LTR (English): at the left.
 * null values break the line (e.g. a month with no events) instead of dropping to 0.
 */
export function buildSeries(values: (number | null)[], max: number, W = 1000, H = 200, rtl = true) {
  const n = values.length;
  const top = max > 0 ? max : 1;
  const step = n > 1 ? W / (n - 1) : 0;
  const xOf = (i: number) => (n > 1 ? (rtl ? W - i * step : i * step) : W / 2);
  const pts = values.map((v, i) => ({ i, v, x: xOf(i), y: v == null ? null : H - (Math.min(Math.max(v, 0), top) / top) * H }));
  // Walk left → right so each segment's x grows (monotonePath needs that).
  const segments: Pt[][] = [];
  let cur: Pt[] = [];
  for (const p of [...pts].sort((a, b) => a.x - b.x)) {
    if (p.y == null) {
      if (cur.length) segments.push(cur);
      cur = [];
    } else cur.push({ x: p.x, y: p.y });
  }
  if (cur.length) segments.push(cur);
  return {
    lines: segments.map(monotonePath),
    areas: segments.filter((s) => s.length > 1).map((s) => `${monotonePath(s)} L${s[s.length - 1].x.toFixed(1)} ${H} L${s[0].x.toFixed(1)} ${H} Z`),
    // Positions in % for HTML overlays (hover dot, tooltip, x labels).
    points: pts.map((p): SeriesPoint => ({ index: p.i, value: p.v, leftPct: (p.x / W) * 100, topPct: p.y == null ? null : (p.y / H) * 100 })),
    /** Width of one point's hover column, in %. */
    stepPct: n > 1 ? 100 / (n - 1) : 100,
  };
}

/** A round axis maximum whose half is round too (156,300 → 160,000; 25 → 30). */
export function niceMax(v: number, integer = false): number {
  if (!(v > 0)) return integer ? 2 : 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const steps = [1, 1.2, 1.6, 2, 2.4, 3, 4, 5, 6, 8, 10];
  let top = (steps.find((s) => s * p >= v - 1e-9) ?? 10) * p;
  if (integer) {
    top = Math.max(2, Math.ceil(top));
    if (top % 2) top += 1;
  }
  return top;
}

/** Every k-th axis label so at most `max` labels show. */
export const labelEvery = (n: number, max: number) => Math.max(1, Math.ceil(n / max));

/** Tooltip/annotation alignment near the chart edges, so a label never spills out of the card. */
export function edgeShift(leftPct: number): string {
  if (leftPct > 90) return "-translate-x-[90%]";
  if (leftPct < 10) return "-translate-x-[10%]";
  return "-translate-x-1/2";
}

/** Index of the largest value (first one on ties), or -1 when every value is 0 or empty. */
export function peakIndex(values: (number | null)[]): number {
  let best = -1;
  values.forEach((v, i) => {
    if (v != null && v > 0 && (best < 0 || v > (values[best] ?? 0))) best = i;
  });
  return best;
}

/** Running total of a monthly series. */
export const cumulative = (values: number[]) => values.reduce<number[]>((acc, v, i) => [...acc, (i ? acc[i - 1] : 0) + v], []);

/** Whole riyals with thousands separators (Latin digits, like the rest of the app). */
export const sar = (v: number) => Math.round(v).toLocaleString("en-US");
const one = (v: number) => Number(v.toFixed(1)).toLocaleString("en-US");
/** 156,300 → «156.3 ألف» (axis labels and the annotation). */
export function compactSar(v: number, t: T): string {
  if (v >= 1_000_000) return t("{n} مليون", { n: one(v / 1_000_000) });
  if (v >= 1000) return t("{n} ألف", { n: one(v / 1000) });
  return sar(v);
}
