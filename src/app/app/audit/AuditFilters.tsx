"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { useI18n } from "@/lib/i18n/client";

type Option = { value: string; label: string };
type Filters = { q: string; actor: string; entity: string };

/**
 * Instant filters (design v2: no «تصفية» button). Writes the same `q` / `actor` / `entity` params the page reads
 * and goes back to page 1, like the old form did. Still a plain GET form, so «مدار» treats it as a filter.
 */
export function AuditFilters({ q, actor, entity, actors, entities }: Filters & { actors: Option[]; entities: Option[] }) {
  const { t } = useI18n();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [form, setForm] = useState<Filters>({ q, actor, entity });
  // What we last put in the address, and what the server last gave back: only follow the address when it changed
  // from elsewhere (back button, «مدار»), never our own echo (so typing isn't overwritten).
  const [sent, setSent] = useState<Filters>({ q, actor, entity });
  const [seen, setSeen] = useState<Filters>({ q, actor, entity });
  if (seen.q !== q || seen.actor !== actor || seen.entity !== entity) {
    setSeen({ q, actor, entity });
    if (q !== sent.q || actor !== sent.actor || entity !== sent.entity) {
      setForm({ q, actor, entity });
      setSent({ q, actor, entity });
    }
  }

  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    const ref = timer;
    return () => clearTimeout(ref.current);
  }, []);

  const apply = (next: Filters) => {
    clearTimeout(timer.current);
    const clean = { ...next, q: next.q.trim() };
    const params = new URLSearchParams();
    if (clean.actor) params.set("actor", clean.actor);
    if (clean.entity) params.set("entity", clean.entity);
    if (clean.q) params.set("q", clean.q);
    setSent(clean);
    const s = params.toString();
    start(() => router.replace(`/app/audit${s ? `?${s}` : ""}`, { scroll: false }));
  };
  const choose = (key: "actor" | "entity", value: string) => {
    const next = { ...form, [key]: value };
    setForm(next);
    apply(next);
  };

  return (
    <form role="search" className="mb-6 grid gap-2 sm:grid-cols-3" data-pending={pending || undefined}>
      <label className="relative">
        <span className="sr-only">{t("بحث في الإجراء (مثل approved)")}</span>
        <Search aria-hidden className="pointer-events-none absolute start-3 top-3 size-4 text-fg-3" strokeWidth={1.75} />
        <input
          type="search"
          name="q"
          value={form.q}
          onChange={(e) => {
            const next = { ...form, q: e.target.value };
            setForm(next);
            clearTimeout(timer.current);
            timer.current = setTimeout(() => apply(next), 300);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              apply(form);
            }
          }}
          placeholder={t("بحث في الإجراء (مثل approved)")}
          className="input ps-9"
          autoComplete="off"
        />
      </label>
      <label>
        <span className="sr-only">{t("المنفّذ")}</span>
        <select name="actor" value={form.actor} onChange={(e) => choose("actor", e.target.value)} className="input">
          <option value="">{t("كل المنفّذين")}</option>
          {actors.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </label>
      <label>
        <span className="sr-only">{t("القسم")}</span>
        <select name="entity" value={form.entity} onChange={(e) => choose("entity", e.target.value)} className="input">
          <option value="">{t("كل الأقسام")}</option>
          {entities.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </label>
    </form>
  );
}
