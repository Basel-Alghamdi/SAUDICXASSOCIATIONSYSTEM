import Link from "next/link";
import type { ReactNode } from "react";
import type { UserLabel } from "@/features/tickets/labels";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

export const btn = {
  primary:
    "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-indigo-500 px-5 text-base font-semibold text-on-accent shadow-sm transition hover:bg-brand-800 active:scale-[.98] disabled:opacity-50",
  secondary:
    "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-night-900 px-5 text-base font-semibold text-snow transition hover:bg-slate-100 active:scale-[.98] disabled:opacity-50",
  danger:
    "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 text-base font-semibold text-on-accent transition hover:bg-rose-500 active:scale-[.98] disabled:opacity-50",
  ghost: "inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-snow",
};

/** The Madar wordmark from the design system: «مدار» + MADAR in a pill, with the three orbit dots. */
export function Logo({ sub, className }: { sub?: string; className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-2.5", className)}>
      <span className="text-2xl font-black leading-none text-snow">مدار</span>
      <span className="flex flex-col leading-none">
        <span className="font-latin text-[10px] font-black tracking-[.2em] text-violet-300">MADAR</span>
        {sub && <span className="mt-1 text-xs text-mist">{sub}</span>}
      </span>
      <span aria-hidden className="flex gap-1">
        <span className="size-1.5 rounded-full bg-cyan-300" />
        <span className="size-1.5 rounded-full bg-violet-300" />
        <span className="size-1.5 rounded-full bg-mint-300" />
      </span>
    </span>
  );
}

/** Small uppercase-style label above a section title (DS "eyebrow", violet-300 on night). */
export function Eyebrow({ children }: { children: ReactNode }) {
  return <p className="mb-2 text-sm font-medium text-mist">{children}</p>;
}

/** A KPI tile: label, a calm neutral number, optional note. `tone` only tints a small marker beside the label. */
export function Stat({ label, value, note, tone = "cyan" }: { label: string; value: ReactNode; note?: ReactNode; tone?: "cyan" | "mint" | "cream" | "coral" | "violet" }) {
  const dot = { cyan: "bg-indigo-500", mint: "bg-mint-300", cream: "bg-cream-200", coral: "bg-coral-400", violet: "bg-violet-300" }[tone];
  return (
    <div className="rounded-2xl border border-slate-200 bg-night-900 p-4 shadow-sm">
      <p className="flex items-center gap-2 text-sm text-mist"><span aria-hidden className={cx("size-2 rounded-full", dot)} />{label}</p>
      <p className="mt-2 text-2xl font-black tabular-nums text-snow sm:text-3xl">{value}</p>
      {note && <p className="mt-1 text-xs text-slate-500">{note}</p>}
    </div>
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cx("rounded-2xl border border-slate-200 bg-night-900 p-4 shadow-sm sm:p-6", className)}>{children}</section>;
}

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-black text-snow sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-slate-600">{subtitle}</p>}
      </div>
      {action}
    </header>
  );
}

const TONES: Record<UserLabel["tone"], string> = {
  amber: "bg-amber-100 text-amber-900 ring-amber-200",
  blue: "bg-sky-100 text-sky-900 ring-sky-200",
  green: "bg-emerald-100 text-emerald-900 ring-emerald-200",
  slate: "bg-slate-100 text-slate-700 ring-slate-200",
  rose: "bg-rose-100 text-rose-900 ring-rose-200",
};

export function LabelBadge({ label }: { label: Pick<UserLabel, "label" | "tone"> }) {
  return (
    <span className={cx("inline-flex items-center rounded-full px-3 py-1 text-sm font-semibold ring-1 ring-inset", TONES[label.tone])}>
      {label.label}
    </span>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 bg-night-900/60 p-8 text-center">
      <p className="text-lg font-semibold text-slate-700">{title}</p>
      {children && <div className="mt-3 text-slate-500">{children}</div>}
    </div>
  );
}

export function MockBadge() {
  return (
    <span title="بعض الخدمات تعمل بدون مفاتيح حقيقية" className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
      وضع تجريبي
    </span>
  );
}

export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="mb-3 inline-flex min-h-11 items-center gap-1 text-cyan-300 hover:underline">
      <span aria-hidden>→</span> {children}
    </Link>
  );
}

const dateFmt = new Intl.DateTimeFormat("ar-SA-u-nu-latn-ca-gregory", {
  timeZone: "Asia/Riyadh",
  day: "numeric",
  month: "long",
  year: "numeric",
});
const dateTimeFmt = new Intl.DateTimeFormat("ar-SA-u-nu-latn-ca-gregory", {
  timeZone: "Asia/Riyadh",
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});
export const formatDate = (iso: string) => dateFmt.format(new Date(iso));
export const formatDateTime = (iso: string) => dateTimeFmt.format(new Date(iso));
