"use client";

import { Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { btn, cx } from "@/components/ui";
import { useI18n } from "@/lib/i18n/client";

type Json = Record<string, unknown> | null;
export type AuditRow = {
  id: number;
  /** Time of day, already formatted for the page language. */
  time: string;
  /** Full date and time, for the details panel. */
  when: string;
  actorType: string;
  actorLabel: string;
  action: string;
  /** The section's name, or null when it has none (then the raw entity is shown). */
  entityLabel: string | null;
  entity: string;
  entityId: string | null;
  who: string;
  approver: string | null;
  before: Json;
  after: Json;
};
export type AuditDay = { key: string; label: string; rows: AuditRow[] };

/** Executor: مستخدم neutral, النظام outlined, مدار brand tint with a sparkle. */
function ActorBadge({ type, label }: { type: string; label: string }) {
  if (type === "ai" || type === "github") {
    return (
      <span className="badge badge--brand badge--tag">
        <Sparkles aria-hidden className="size-3" strokeWidth={1.75} />
        {label}
      </span>
    );
  }
  if (type === "system") return <span className="badge badge--tag border border-line-strong text-fg-2">{label}</span>;
  return <span className="badge badge--neutral badge--tag">{label}</span>;
}

function changedKeys(before: Json, after: Json): Set<string> {
  const keys = new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})]);
  return new Set([...keys].filter((k) => k !== "updated_at" && JSON.stringify(before?.[k]) !== JSON.stringify(after?.[k])));
}

function JsonBlock({ title, value, changed }: { title: string; value: Json; changed: Set<string> }) {
  if (!value) return null;
  return (
    <div className="min-w-0">
      <p className="mb-1 text-[13px] leading-5 text-fg-3">{title}</p>
      <div dir="ltr" className="mono overflow-x-auto rounded-lg border border-line bg-subtle p-3 text-xs leading-5">
        {Object.entries(value).map(([k, v]) => (
          <div key={k} className={cx("whitespace-pre-wrap break-all", changed.has(k) && "bg-warning-bg")}>
            <span className="text-fg-3">{k}:</span> {JSON.stringify(v)}
          </div>
        ))}
      </div>
    </div>
  );
}

/** One action's details (who, approver, before/after) in a side panel, never expanded inside the list. */
function DetailsPanel({ r, onClose }: { r: AuditRow; onClose: () => void }) {
  const { t } = useI18n();
  const changed = changedKeys(r.before, r.after);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <>
      <div aria-hidden className="fixed inset-0 z-40 bg-black/40" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-labelledby="audit-panel-title" className="side-panel flex flex-col gap-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="audit-panel-title" className="mono break-all text-base font-semibold leading-6">{r.action}</h2>
            <p className="mt-0.5 text-[13px] leading-5 text-fg-3">
              {r.entityLabel ?? <span className="mono">{r.entity}</span>} · {r.when}
            </p>
          </div>
          <button type="button" onClick={onClose} autoFocus aria-label={t("إغلاق")} className={cx(btn.ghost, btn.sm, "w-8 shrink-0 px-0 text-fg-2")}>
            <X aria-hidden className="size-4" strokeWidth={1.75} />
          </button>
        </div>
        <div className="flex flex-col gap-2 text-sm">
          <p className="flex flex-wrap items-center gap-2">
            <span className="text-fg-3">{t("المنفّذ:")}</span>
            <ActorBadge type={r.actorType} label={r.actorLabel} />
            {r.who && <span dir="auto">{r.who}</span>}
          </p>
          {r.approver && (
            <p>
              <span className="text-fg-3">{t("المعتمِد:")}</span> <span dir="auto">{r.approver}</span>
            </p>
          )}
          {r.entityId && (
            <p>
              <span className="text-fg-3">{t("المعرّف:")}</span> <span dir="ltr" className="mono text-xs">{r.entityId}</span>
            </p>
          )}
        </div>
        <JsonBlock title={t("قبل")} value={r.before} changed={changed} />
        <JsonBlock title={t("بعد")} value={r.after} changed={changed} />
      </div>
    </>
  );
}

/** The actions grouped by day, each day a table; a row opens its details in the side panel. */
export function AuditLog({ days }: { days: AuditDay[] }) {
  const { t } = useI18n();
  const [sel, setSel] = useState<AuditRow | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const open = (r: AuditRow, el: HTMLElement) => {
    opener.current = el;
    setSel(r);
  };
  const close = () => {
    setSel(null);
    opener.current?.focus();
  };

  return (
    <>
      <div className="flex flex-col gap-6">
        {days.map((d) => (
          <section key={d.key} aria-labelledby={`audit-day-${d.key}`}>
            <h2 id={`audit-day-${d.key}`} className="mb-2 text-[13px] font-semibold leading-5 text-fg-2">{d.label}</h2>
            <div className="card ds-table-wrap">
              <table className="ds-table min-w-[44rem] table-fixed">
                <thead>
                  <tr>
                    <th scope="col" className="w-[8.5rem]">{t("الوقت")}</th>
                    <th scope="col" className="w-[14rem]">{t("المنفّذ")}</th>
                    <th scope="col">{t("الإجراء")}</th>
                    <th scope="col" className="w-[30%]">{t("القسم")}</th>
                  </tr>
                </thead>
                <tbody>
                  {d.rows.map((r) => (
                    <tr
                      key={r.id}
                      aria-selected={sel?.id === r.id}
                      onClick={(e) => open(r, e.currentTarget.querySelector("button") ?? e.currentTarget)}
                      className="cursor-pointer"
                    >
                      <td className="num h-13 whitespace-nowrap text-fg-2">{r.time}</td>
                      <td className="h-13">
                        <ActorBadge type={r.actorType} label={r.actorLabel} />
                      </td>
                      <td className="h-13">
                        <button
                          type="button"
                          dir="ltr"
                          aria-haspopup="dialog"
                          onClick={(e) => {
                            e.stopPropagation();
                            open(r, e.currentTarget);
                          }}
                          className="mono block max-w-full truncate text-start text-[13px] text-fg hover:underline"
                        >
                          {r.action}
                        </button>
                      </td>
                      <td className="h-13 truncate">
                        {r.entityLabel ?? <span dir="ltr" className="mono text-[13px] text-fg-3">{r.entity}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ))}
      </div>
      {sel && <DetailsPanel r={sel} onClose={close} />}
    </>
  );
}
