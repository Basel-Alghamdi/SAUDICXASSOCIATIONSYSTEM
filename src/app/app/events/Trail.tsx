import { Fragment } from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";

/** Breadcrumb (design v2): the parent pages as links, then the current page. Used by the events and campaigns pages. */
export function Trail({ label, items, current }: { label: string; items: { href: string; label: string }[]; current: string }) {
  return (
    <nav aria-label={label} className="flex min-w-0 flex-wrap items-center gap-1.5 text-sm text-fg-3">
      {items.map((it) => (
        <Fragment key={it.href}>
          <Link href={it.href} className="font-medium text-fg-brand hover:underline">{it.label}</Link>
          {/* Points toward the current page: ‹ in Arabic, › in English. */}
          <ChevronLeft aria-hidden className="size-3.5 shrink-0 [&:dir(ltr)]:-scale-x-100" strokeWidth={1.75} />
        </Fragment>
      ))}
      <span aria-current="page" className="min-w-0 truncate">{current}</span>
    </nav>
  );
}
