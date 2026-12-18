import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronLeft } from "lucide-react";

/** Breadcrumb: the parent page as a link, then the current page (design v2: «طلبات التطوير › T-0009»). */
export function Crumbs({ label, parent, children }: { label: string; parent: { href: string; label: string }; children: ReactNode }) {
  return (
    <nav aria-label={label} className="flex items-center gap-1.5 pb-4 text-sm text-fg-3">
      <Link href={parent.href} className="font-medium text-fg-brand hover:underline">
        {parent.label}
      </Link>
      {/* Points forward: ‹ in Arabic, › in English. */}
      <ChevronLeft aria-hidden className="size-3.5 shrink-0 [&:dir(ltr)]:-scale-x-100" />
      <span aria-current="page">{children}</span>
    </nav>
  );
}
