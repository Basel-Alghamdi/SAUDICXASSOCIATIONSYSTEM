"use client";

import { useEffect, useState, type ReactNode } from "react";
import { cx } from "@/components/ui";
import { MemberPanel, membershipStatus, type Row } from "./MemberRow";
import { RISK_FILL } from "./levels";
import { useI18n } from "@/lib/i18n/client";

/**
 * The members of one risk level as a table, and the selected member's details beside it. Selecting another row
 * only swaps the panel's content. On narrower screens the details open as a side panel over the page.
 */
export function RiskBoard({ rows, title, search, more }: { rows: Row[]; title: string; search: ReactNode; more: boolean }) {
  const { t } = useI18n();
  const [sel, setSel] = useState<string | null>(rows[0]?.membershipId ?? null);
  const [open, setOpen] = useState(false); // the overlay on narrow screens
  const current = rows.find((r) => r.membershipId === sel) ?? null;
  const pick = (id: string) => {
    setSel(id);
    setOpen(true);
  };
  const close = () => {
    setOpen(false);
    setSel(null);
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
      <section className="card min-w-0" aria-labelledby="risk-list-title">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-5">
          <h2 id="risk-list-title" className="card__title">
            {title} <span className="num font-normal text-fg-3">· {rows.length}</span>
          </h2>
          {search}
        </div>
        <div className="ds-table-wrap rounded-t-none border-t border-line">
          <table className="ds-table min-w-[36rem]">
            <thead>
              <tr>
                <th scope="col">{t("العضو")}</th>
                <th scope="col">{t("العضوية")}</th>
                <th scope="col" className="w-[13rem]">{t("احتمال المغادرة")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={3} className="h-32 text-center text-fg-3">{t("ما فيه أعضاء هنا.")}</td>
                </tr>
              )}
              {rows.map((r) => (
                <tr key={r.membershipId} aria-selected={r.membershipId === sel} onClick={() => pick(r.membershipId)} className="cursor-pointer">
                  <td className="h-16">
                    <button
                      type="button"
                      aria-controls="risk-panel"
                      onClick={(e) => {
                        e.stopPropagation();
                        pick(r.membershipId);
                      }}
                      className="block max-w-full truncate text-start font-medium text-fg hover:underline"
                    >
                      {r.name}
                    </button>
                    <span className="block text-[13px] leading-5 text-fg-3">
                      {r.number && <span className="mono">{r.number}</span>}
                      {r.number && " · "}
                      {r.plan}
                    </span>
                  </td>
                  <td className="whitespace-nowrap text-fg-2">{membershipStatus(t, r.days)}</td>
                  <td>
                    <div className="flex items-center gap-3">
                      <div className="h-1.5 w-32 overflow-hidden rounded-full bg-muted">
                        <div className={cx("h-full rounded-full", RISK_FILL[r.level])} style={{ width: `${r.score}%` }} />
                      </div>
                      <span className="num w-10 shrink-0 text-[13px] font-semibold">{t("{n}٪", { n: r.score })}</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {more && <p className="border-t border-line p-3 text-center text-[13px] text-fg-3">{t("يظهر أعلى 100. استخدم البحث للباقي.")}</p>}
      </section>

      {open && current && <div aria-hidden className="fixed inset-0 z-40 bg-black/40 xl:hidden" onClick={() => setOpen(false)} />}
      <aside
        id="risk-panel"
        aria-labelledby={current ? "risk-panel-title" : undefined}
        className={cx(
          "card card__body xl:sticky xl:top-6 xl:max-h-[calc(100dvh-3rem)] xl:overflow-y-auto",
          open && current
            ? "max-xl:fixed max-xl:inset-y-0 max-xl:end-0 max-xl:z-[45] max-xl:w-[400px] max-xl:max-w-full max-xl:overflow-y-auto max-xl:rounded-none max-xl:border-y-0 max-xl:border-e-0 max-xl:p-6 max-xl:shadow-panel"
            : "max-xl:hidden",
        )}
      >
        {current ? (
          <MemberPanel key={current.membershipId} r={current} onClose={close} />
        ) : (
          <p className="py-10 text-center text-sm text-fg-3">{t("اختر عضواً من الجدول لعرض التفاصيل.")}</p>
        )}
      </aside>
    </div>
  );
}
