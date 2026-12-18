import Link from "next/link";
import type { ReactNode } from "react";
import type { UserLabel } from "@/features/tickets/labels";
import { intlLocale, translate, type Locale } from "@/lib/i18n";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

/** Buttons (design v2): 40px tall, 8px radius; `sm` is 32px for tables. One primary per page. */
export const btn = {
  primary: "btn btn--primary",
  secondary: "btn btn--secondary",
  danger: "btn btn--danger",
  ghost: "btn btn--ghost",
  sm: "btn--sm",
};

/** The association's logo (CX), with an optional line of text beside it. «مدار» is the name of its AI assistant. */
export function Logo({ sub, className }: { sub?: string; className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-3", className)}>
      <span role="img" aria-label="جمعية تجربة العميل" className="cx-logo h-8 shrink-0" />
      {sub && <span className="border-s border-line-strong ps-3 text-start text-[13px] leading-tight text-fg-2">{sub}</span>}
    </span>
  );
}

/** Small label above a section title. */
export function Eyebrow({ children }: { children: ReactNode }) {
  return <p className="mb-2 text-[13px] font-medium text-fg-3">{children}</p>;
}

/** A stat card: label, one number, a line of context. `visual` sits on the inline-end side (sparkline, ring…). */
export function Stat({ label, value, note, visual }: { label: string; value: ReactNode; note?: ReactNode; visual?: ReactNode; tone?: string }) {
  return (
    <div className="card stat">
      <div className="min-w-0">
        <p className="stat__label">{label}</p>
        <p className="stat__value mt-1">{value}</p>
        {note && <p className="stat__context mt-0.5">{note}</p>}
      </div>
      {visual && <div className="shrink-0">{visual}</div>}
    </div>
  );
}

/** Flat card (white, 1px border, 12px radius, no shadow). */
export function Card({ children, className, title, action }: { children: ReactNode; className?: string; title?: ReactNode; action?: ReactNode }) {
  return (
    <section className={cx("card card__body", className)}>
      {(title || action) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          {title && <h2 className="card__title">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/** One title, one short description, and the page's actions at the end side (the primary one last). */
export function PageHeader({ title, subtitle, action, crumbs }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode; crumbs?: ReactNode }) {
  return (
    <header className="mb-6">
      {crumbs && <div className="mb-2">{crumbs}</div>}
      <div className="page-header">
        <div className="min-w-0">
          <h1 className="page-header__title">{title}</h1>
          {subtitle && <p className="page-header__desc">{subtitle}</p>}
        </div>
        {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
      </div>
    </header>
  );
}

export type Tone = "success" | "warning" | "danger" | "info" | "neutral" | "brand";
const LABEL_TONE: Record<UserLabel["tone"], Tone> = { amber: "warning", blue: "info", green: "success", slate: "neutral", rose: "danger" };

/** Status badge: soft tint, a dot and a word. `tag` = a category label without the dot. */
export function Badge({ tone = "neutral", tag, children, className }: { tone?: Tone; tag?: boolean; children: ReactNode; className?: string }) {
  return <span className={cx("badge", `badge--${tone}`, tag && "badge--tag", className)}>{children}</span>;
}

export function LabelBadge({ label }: { label: Pick<UserLabel, "label" | "tone"> }) {
  return <Badge tone={LABEL_TONE[label.tone]}>{label.label}</Badge>;
}

/** Neutral count (never a red bubble). */
export function Count({ n }: { n?: number }) {
  if (!n) return null;
  return <span className="count">{n > 99 ? "99+" : n}</span>;
}

/** Segmented tabs made of links (filters that live in the address). */
export function TabLinks({ items, label }: { items: { href: string; label: ReactNode; count?: number; active: boolean }[]; label: string }) {
  return (
    <nav aria-label={label} className="tabs">
      {items.map((it) => (
        <Link key={it.href} href={it.href} aria-current={it.active ? "page" : undefined} className="tab" scroll={false}>
          {it.label}
          {it.count !== undefined && <span className="tab__count">{it.count}</span>}
        </Link>
      ))}
    </nav>
  );
}

/** Label, control, and a help/error line that is always there (so nothing jumps when an error appears). */
export function Field({ label, help, error, children, className }: { label: ReactNode; help?: ReactNode; error?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={cx("field", className)}>
      <span className="field__label">{label}</span>
      {children}
      <span role={error ? "alert" : undefined} className={cx("field__help", !!error && "field__help--error")}>{error || help || "\u00a0"}</span>
    </label>
  );
}

export function EmptyState({ title, children, icon }: { title: string; children?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center px-6 py-10 text-center">
      {icon && <span className="mb-3 flex size-10 items-center justify-center rounded-lg bg-hover text-fg-2">{icon}</span>}
      <p className="font-semibold text-fg">{title}</p>
      {children && <div className="mt-1 text-sm text-fg-3">{children}</div>}
    </div>
  );
}

export function MockBadge({ locale = "ar" }: { locale?: Locale }) {
  return (
    <span title={translate(locale, "بعض الخدمات تعمل بدون مفاتيح حقيقية")} className="badge badge--warning">
      {translate(locale, "وضع تجريبي")}
    </span>
  );
}

/** Breadcrumb back to the parent page. */
export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="mb-2 inline-flex items-center gap-1 text-sm font-medium text-fg-brand hover:underline">
      {/* Points back toward the start: → in Arabic, ← in English. */}
      <span aria-hidden className="inline-block [&:dir(ltr)]:-scale-x-100">→</span> {children}
    </Link>
  );
}

const DATE: Intl.DateTimeFormatOptions = { timeZone: "Asia/Riyadh", day: "numeric", month: "long", year: "numeric" };
const DATE_TIME: Intl.DateTimeFormatOptions = { timeZone: "Asia/Riyadh", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" };
const dateFmt = { ar: new Intl.DateTimeFormat(intlLocale("ar"), DATE), en: new Intl.DateTimeFormat(intlLocale("en"), DATE) };
const dateTimeFmt = { ar: new Intl.DateTimeFormat(intlLocale("ar"), DATE_TIME), en: new Intl.DateTimeFormat(intlLocale("en"), DATE_TIME) };
export const formatDate = (iso: string, locale: Locale = "ar") => dateFmt[locale].format(new Date(iso));
export const formatDateTime = (iso: string, locale: Locale = "ar") => dateTimeFmt[locale].format(new Date(iso));
