"use client";

import { Languages } from "lucide-react";
import { useI18n, useSwitchLocale } from "@/lib/i18n/client";

/** A small pill that switches between Arabic and English; its label is the language you switch to. */
export function LanguageSwitch({ className = "" }: { className?: string }) {
  const { locale } = useI18n();
  const switchLocale = useSwitchLocale();
  const next = locale === "ar" ? "en" : "ar";
  return (
    <button
      type="button"
      onClick={() => switchLocale(next)}
      className={`inline-flex min-h-10 items-center gap-2 rounded-full px-3 text-sm text-mist transition hover:bg-slate-100 hover:text-snow ${className}`}
    >
      <Languages aria-hidden className="size-4" strokeWidth={1.75} />
      <span lang={next}>{next === "en" ? "English" : "العربية"}</span>
    </button>
  );
}
