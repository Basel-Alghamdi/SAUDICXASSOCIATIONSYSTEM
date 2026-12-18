import Link from "next/link";
import type { ReactNode } from "react";
import { LabelBadge, TabLinks, btn, cx, formatDate } from "@/components/ui";
import { userLabel } from "@/features/tickets/labels";
import { formatTicketNumber } from "@/features/tickets/state";
import type { TicketCardData } from "@/features/tickets/TicketCard";
import type { Locale, T } from "@/lib/i18n";

/** «كل الطلبات / طلباتي»: admins switch between every request and their own. */
export function ScopeSwitch({ mine, t }: { mine: boolean; t: T }) {
  return (
    <TabLinks
      label={t("نطاق الطلبات")}
      items={[
        { href: "/app/tickets", label: t("كل الطلبات"), active: !mine },
        { href: "/app/tickets/mine", label: t("طلباتي"), active: mine },
      ]}
    />
  );
}

/**
 * Requests as a table: number · request · requester (admins) · date · status · «راجع».
 * `reasons` shows why a request was not approved or was closed, under its title (the requester's own list).
 */
export function TicketsTable({
  tickets,
  t,
  locale,
  requester = false,
  reasons = false,
  empty,
}: {
  tickets: TicketCardData[];
  t: T;
  locale: Locale;
  requester?: boolean;
  reasons?: boolean;
  empty: ReactNode;
}) {
  const cols = requester ? 6 : 5;
  return (
    <div className="card">
      <div className="ds-table-wrap">
        <table className="ds-table min-w-[640px]">
          <thead>
            <tr>
              <th scope="col" className="w-[11%]">{t("الرقم|ticket")}</th>
              <th scope="col" className={requester ? "w-[37%]" : "w-[47%]"}>{t("الطلب|ticket")}</th>
              {requester && <th scope="col" className="w-[18%]">{t("مقدّم الطلب")}</th>}
              <th scope="col" className="w-[14%]">{t("التاريخ")}</th>
              <th scope="col" className="w-[12%]">{t("الحالة|ticket")}</th>
              <th scope="col" className="w-[8%]">
                <span className="sr-only">{t("فتح الطلب")}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {tickets.length === 0 ? (
              <tr>
                <td colSpan={cols} className="h-40 text-center text-fg-3">
                  {empty}
                </td>
              </tr>
            ) : (
              tickets.map((tk) => {
                const label = userLabel(tk.status);
                const href = `/app/tickets/${tk.id}`;
                const reason = reasons && (tk.status === "rejected" || tk.status === "closed") ? (tk.closed_reason ?? tk.rejected_reason) : null;
                return (
                  <tr key={tk.id}>
                    <td className="mono whitespace-nowrap text-[13px] text-fg-2">{formatTicketNumber(tk.number)}</td>
                    <th scope="row" className="py-2 font-normal">
                      <Link href={href} className="font-medium text-fg hover:text-fg-brand">
                        {tk.title}
                      </Link>
                      {reason && (
                        <p className="line-clamp-1 text-[13px] leading-5 text-fg-3">
                          {t("السبب:")} {reason}
                        </p>
                      )}
                    </th>
                    {requester && <td>{tk.requester_name ?? "—"}</td>}
                    <td className="num whitespace-nowrap text-fg-2">{formatDate(tk.created_at, locale)}</td>
                    <td>
                      <LabelBadge label={{ ...label, label: t(label.label) }} />
                    </td>
                    <td className="text-end">
                      <Link href={href} className={cx(btn.secondary, btn.sm)}>
                        {t("راجع")}
                      </Link>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
