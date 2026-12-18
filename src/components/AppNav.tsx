"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "./ui";
import { NavIcon, type NavIconName } from "./icons";
import { useI18n } from "@/lib/i18n/client";

/** `group` starts a titled section in the side menu (items of a section must be next to each other). */
export type NavItem = { href: string; label: string; icon: NavIconName; badge?: number; exact?: boolean; group?: string };

function isActive(pathname: string, item: NavItem) {
  if (item.exact) return pathname === item.href;
  if (item.href === "/app/tickets") return pathname === "/app/tickets" || /^\/app\/tickets\/(?!new|mine)/.test(pathname);
  return pathname === item.href || pathname.startsWith(item.href + "/");
}

/** Neutral count (design v2: never a red bubble). */
function Badge({ n }: { n?: number }) {
  if (!n) return null;
  return <span className="count">{n > 99 ? "99+" : n}</span>;
}

export function SideNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  const { t } = useI18n();
  return (
    <nav aria-label={t("القائمة الرئيسية")} className="space-y-0.5">
      {items.map((item, i) => (
        <div key={item.href}>
          {item.group && item.group !== items[i - 1]?.group && (
            <p className="nav-group__label pt-5">{item.group}</p>
          )}
        <Link
          href={item.href}
          aria-current={isActive(pathname, item) ? "page" : undefined}
          className="nav-item"
        >
          <NavIcon name={item.icon} className="size-[18px] shrink-0" />
          <span className="flex-1">{item.label}</span>
          <Badge n={item.badge} />
        </Link>
        </div>
      ))}
    </nav>
  );
}

export function BottomNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  const { t } = useI18n();
  return (
    <nav
      aria-label={t("القائمة الرئيسية")}
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul className="flex">
        {items.map((item) => (
          <li key={item.href} className="flex-1">
            <Link
              href={item.href}
              aria-current={isActive(pathname, item) ? "page" : undefined}
              className={cx(
                "relative flex min-h-16 flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-medium leading-tight",
                isActive(pathname, item) ? "text-fg-brand" : "text-fg-2",
              )}
            >
              <NavIcon name={item.icon} className="size-6" />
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
