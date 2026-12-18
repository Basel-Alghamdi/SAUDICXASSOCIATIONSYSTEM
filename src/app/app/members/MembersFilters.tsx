"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { useI18n } from "@/lib/i18n/client";

/**
 * Instant search + membership type (design v2: no «بحث» button). Writes the same `q` / `plan` params the page
 * reads, keeps `status`, and goes back to page 1. Still a plain GET form, so «مدار» treats it as a filter.
 */
export function MembersFilters({
  q,
  plan,
  status,
  view,
  plans,
}: {
  q: string;
  plan: string;
  status?: string;
  view?: string;
  plans: { code: string; name_ar: string }[];
}) {
  const { t } = useI18n();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [text, setText] = useState(q);
  const [type, setType] = useState(plan);
  // What we last put in the address, and what the server last gave back: only follow the address when it changed
  // from elsewhere (back button, a status tab, «مدار»), never our own echo (so typing isn't overwritten).
  const [sent, setSent] = useState({ q, plan });
  const [seen, setSeen] = useState({ q, plan });
  if (seen.q !== q || seen.plan !== plan) {
    setSeen({ q, plan });
    if (q !== sent.q || plan !== sent.plan) {
      setText(q);
      setType(plan);
      setSent({ q, plan });
    }
  }

  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    const ref = timer;
    return () => clearTimeout(ref.current);
  }, []);

  const apply = (nextQ: string, nextPlan: string) => {
    clearTimeout(timer.current);
    const query = nextQ.trim();
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (nextPlan) params.set("plan", nextPlan);
    if (status) params.set("status", status);
    if (view === "kanban") params.set("view", view);
    setSent({ q: query, plan: nextPlan });
    const s = params.toString();
    start(() => router.replace(`/app/members${s ? `?${s}` : ""}`, { scroll: false }));
  };

  return (
    <form role="search" className="flex flex-wrap gap-2" data-pending={pending || undefined}>
      <label className="relative w-[300px] max-w-full">
        <span className="sr-only">{t("بحث في الأعضاء")}</span>
        <Search aria-hidden className="pointer-events-none absolute start-3 top-3 size-4 text-fg-3" strokeWidth={1.75} />
        <input
          type="search"
          name="q"
          value={text}
          onChange={(e) => {
            const v = e.target.value;
            setText(v);
            clearTimeout(timer.current);
            timer.current = setTimeout(() => apply(v, type), 300);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              apply(text, type);
            }
          }}
          placeholder={t("الاسم، البريد، الجوال أو رقم العضوية")}
          className="input ps-9"
          autoComplete="off"
        />
      </label>
      <label className="w-[170px] max-w-full">
        <span className="sr-only">{t("نوع العضوية")}</span>
        <select
          name="plan"
          value={type}
          onChange={(e) => {
            setType(e.target.value);
            apply(text, e.target.value);
          }}
          className="input"
        >
          <option value="">{t("كل أنواع العضوية")}</option>
          {plans.map((p) => (
            <option key={p.code} value={p.code}>
              {p.name_ar}
            </option>
          ))}
        </select>
      </label>
      {/* Keeps the status tab when «مدار» builds the search address from this form. */}
      {status && <input type="hidden" name="status" value={status} />}
      {view === "kanban" && <input type="hidden" name="view" value={view} />}
    </form>
  );
}
