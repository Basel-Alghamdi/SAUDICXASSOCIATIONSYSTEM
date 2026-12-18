import type { ReactNode } from "react";
import { cx } from "@/components/ui";

/**
 * One summary card split into cells (design v2): a label, one number and an optional line of context per cell.
 * The 1px lines between cells are the card's border colour showing through a 1px gap, so they stay right
 * whether the cells sit in one row or wrap.
 */
export function Summary({ label, cells }: { label: string; cells: { label: string; value: ReactNode; note?: ReactNode }[] }) {
  return (
    <section aria-label={label} className={cx("card grid gap-px overflow-hidden bg-line", cells.length === 4 ? "grid-cols-2 lg:grid-cols-4" : "grid-cols-1 sm:grid-cols-3")}>
      {cells.map((s) => (
        <div key={s.label} className="flex min-w-0 flex-col gap-0.5 bg-surface px-5 py-[18px]">
          <span className="text-sm text-fg-2">{s.label}</span>
          <span className="num text-2xl font-semibold leading-8">{s.value}</span>
          {s.note && <span className="text-[13px] leading-5 text-fg-3">{s.note}</span>}
        </div>
      ))}
    </section>
  );
}
