"use client";

import Link from "next/link";
import { useI18n } from "@/lib/i18n/client";
import { REGISTER_STATUS, type RegisterStatus } from "./register";
import { StatusBadge } from "./ui";

export type KanbanCard = {
  membership_id: string;
  membership_number: string | null;
  holder_name: string;
  city: string | null;
  plan_name_ar: string;
};

export type KanbanColumn = {
  status: RegisterStatus;
  count: number;
  cards: KanbanCard[];
  /** Opens the table filtered to this status when the column has more cards than shown. */
  moreHref?: string;
};

/**
 * Read-only board of memberships grouped by register status. No drag and drop, nothing is written:
 * each card only links to the member profile. Scrolls sideways on small screens; follows the page direction.
 */
export function MembersKanban({ columns }: { columns: KanbanColumn[] }) {
  const { t } = useI18n();
  return (
    <div className="-mx-1 overflow-x-auto px-1 pb-2">
      <div className="flex gap-3">
        {columns.map((col) => (
          <section
            key={col.status}
            aria-label={t(REGISTER_STATUS[col.status].label)}
            className="card flex w-[280px] shrink-0 flex-col overflow-hidden sm:w-auto sm:min-w-[240px] sm:flex-1"
          >
            <header className="flex items-center justify-between gap-2 border-b border-line px-3 py-2.5">
              <StatusBadge status={col.status} />
              <span className="num text-[13px] font-medium text-fg-2">{col.count}</span>
            </header>
            <ul className="flex max-h-[640px] flex-col gap-2 overflow-y-auto p-2">
              {col.cards.length === 0 ? (
                <li className="px-2 py-6 text-center text-[13px] text-fg-3">{t("لا توجد عضويات")}</li>
              ) : (
                col.cards.map((c) => (
                  <li key={c.membership_id} className="relative rounded-lg border border-line bg-surface p-3 transition-colors hover:bg-hover">
                    <Link
                      href={`/app/members/${c.membership_id}`}
                      className="block truncate font-medium text-fg after:absolute after:inset-0 hover:underline"
                    >
                      {c.holder_name}
                    </Link>
                    {c.membership_number && <span className="mono block text-xs text-fg-3">{c.membership_number}</span>}
                    <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[13px] text-fg-2">
                      <span className="truncate">{c.plan_name_ar}</span>
                      <span className={c.city ? "truncate" : "text-fg-3"}>{c.city || "—"}</span>
                    </div>
                  </li>
                ))
              )}
            </ul>
            {col.moreHref && (
              <Link href={col.moreHref} className="border-t border-line px-3 py-2 text-center text-[13px] text-fg-2 hover:bg-hover hover:text-fg">
                {t("عرض كل {n} في الجدول", { n: col.count })}
              </Link>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
