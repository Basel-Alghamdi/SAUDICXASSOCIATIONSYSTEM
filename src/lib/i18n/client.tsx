"use client";

import { useRouter } from "next/navigation";
import { createContext, useContext, useLayoutEffect, useMemo, type ReactNode } from "react";
import { DEFAULT_LOCALE, LOCALE_COOKIE, dirOf, intlLocale, makeT, type Locale } from "./index";

const LocaleContext = createContext<Locale>(DEFAULT_LOCALE);
// Resolves the cross-fade of a language switch once the page has re-rendered in the new language.
let settleSwitch: (() => void) | null = null;

/**
 * Gives client components the language, and keeps <html lang/dir> in step with it
 * (the root layout is always Arabic; the app shell sets `dir` on its own wrapper for the first paint).
 */
export function LocaleProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  useLayoutEffect(() => {
    const html = document.documentElement;
    const prev = { lang: html.lang, dir: html.dir };
    html.lang = locale;
    html.dir = dirOf(locale);
    settleSwitch?.();
    settleSwitch = null;
    return () => {
      html.lang = prev.lang;
      html.dir = prev.dir;
    };
  }, [locale]);
  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>;
}

/** For client components: `const { t, locale } = useI18n()`. */
export function useI18n() {
  const locale = useContext(LocaleContext);
  return useMemo(() => ({ locale, t: makeT(locale), intl: intlLocale(locale) }), [locale]);
}

/** Switch language: remember it on this device and re-render the page, with a short cross-fade. */
export function useSwitchLocale() {
  const router = useRouter();
  return (next: Locale) => {
    document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion || typeof document.startViewTransition !== "function") return router.refresh();
    document.startViewTransition(
      () =>
        new Promise<void>((resolve) => {
          settleSwitch = resolve;
          setTimeout(resolve, 3000); // never hold the page frozen if the refresh is slow
          router.refresh();
        }),
    );
  };
}
