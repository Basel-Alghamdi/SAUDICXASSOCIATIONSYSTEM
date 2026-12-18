"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Field } from "@/components/ui";
import { useI18n } from "@/lib/i18n/client";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The dashboard period as one segmented control: the presets are links (?from=&to=), «مخصص» opens a small
 * floating box with two date fields that apply as soon as both are valid (no separate «عرض» button).
 */
export function PeriodPicker({ presets, from, to }: { presets: { label: string; from: string; to: string }[]; from: string; to: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const custom = !presets.some((p) => p.from === from && p.to === to);
  const [open, setOpen] = useState(false);
  const [range, setRange] = useState({ from, to });
  const [shownFor, setShownFor] = useState({ from, to });
  const box = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Keep the fields in step with the address (a preset was chosen, or the page was reloaded).
  if (shownFor.from !== from || shownFor.to !== to) {
    setShownFor({ from, to });
    setRange({ from, to });
  }

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  useEffect(() => () => clearTimeout(timer.current), []);

  const apply = (next: { from: string; to: string }, wait = 500) => {
    clearTimeout(timer.current);
    if (!DATE.test(next.from) || !DATE.test(next.to)) return;
    if (next.from === from && next.to === to) return;
    timer.current = setTimeout(() => router.replace(`/app/dashboard?from=${next.from}&to=${next.to}`, { scroll: false }), wait);
  };
  const change = (key: "from" | "to", value: string) => {
    const next = { ...range, [key]: value };
    setRange(next);
    apply(next);
  };

  return (
    <div ref={box} className="relative">
      <nav aria-label={t("الفترة")} className="tabs">
        {presets.map((p) => (
          <Link key={p.label} href={`/app/dashboard?from=${p.from}&to=${p.to}`} scroll={false} className="tab" aria-current={p.from === from && p.to === to ? "page" : undefined}>
            {p.label}
          </Link>
        ))}
        <button type="button" className="tab" aria-current={custom ? "page" : undefined} aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen((o) => !o)}>
          {t("مخصص")}
        </button>
      </nav>
      {open && (
        <form
          role="dialog"
          aria-label={t("فترة مخصصة")}
          className="card absolute end-0 top-full z-30 mt-2 grid w-[min(360px,calc(100vw-2rem))] grid-cols-2 gap-3 p-4 pb-1 shadow-float"
          onSubmit={(e) => {
            e.preventDefault();
            apply(range, 0);
          }}
        >
          <Field label={t("من")}>
            <input type="date" name="from" className="input" value={range.from} max={range.to || undefined} onChange={(e) => change("from", e.target.value)} />
          </Field>
          <Field label={t("إلى")}>
            <input type="date" name="to" className="input" value={range.to} min={range.from || undefined} onChange={(e) => change("to", e.target.value)} />
          </Field>
        </form>
      )}
    </div>
  );
}
