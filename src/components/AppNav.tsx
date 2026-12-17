"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "./ui";

export type NavItem = { href: string; label: string; icon: string; badge?: number; exact?: boolean };

function isActive(pathname: string, item: NavItem) {
  if (item.exact) return pathname === item.href;
  if (item.href === "/app/tickets") return pathname === "/app/tickets" || /^\/app\/tickets\/(?!new|mine)/.test(pathname);
  return pathname === item.href || pathname.startsWith(item.href + "/");
}

function Badge({ n }: { n?: number }) {
  if (!n) return null;
  return (
    <span className="min-w-5 rounded-full bg-rose-600 px-1.5 text-center text-xs font-bold leading-5 text-white">{n > 99 ? "99+" : n}</span>
  );
}

export function SideNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="القائمة الرئيسية" className="space-y-1">
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={isActive(pathname, item) ? "page" : undefined}
          className={cx(
            "flex min-h-11 items-center gap-3 rounded-xl px-3 font-medium transition",
            isActive(pathname, item) ? "bg-brand-700 text-white" : "text-slate-700 hover:bg-slate-100",
          )}
        >
          <span aria-hidden className="text-lg">{item.icon}</span>
          <span className="flex-1">{item.label}</span>
          <Badge n={item.badge} />
        </Link>
      ))}
    </nav>
  );
}

export function BottomNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  return (
    <nav
      aria-label="القائمة الرئيسية"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
    >
      <ul className="flex">
        {items.map((item) => (
          <li key={item.href} className="flex-1">
            <Link
              href={item.href}
              aria-current={isActive(pathname, item) ? "page" : undefined}
              className={cx(
                "relative flex min-h-16 flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-medium leading-tight",
                isActive(pathname, item) ? "text-brand-700" : "text-slate-500",
              )}
            >
              <span aria-hidden className="text-xl">{item.icon}</span>
              <span className="text-center">{item.label}</span>
              {item.badge ? (
                <span className="absolute top-1.5 start-1/2 ms-2">
                  <Badge n={item.badge} />
                </span>
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
