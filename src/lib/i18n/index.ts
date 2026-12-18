/**
 * Madar i18n: Arabic is the source language and the default; English is optional.
 *
 * Wrap a UI string in `t()` with its Arabic text as the key: `t("لوحة البيانات")` → "Dashboard" in English.
 * Variables use {braces}: `t("{n} عضو", { n })`. A string with no English entry falls back to Arabic,
 * and `i18n.test.ts` fails if any `t("…")` in the code has no entry.
 * When one Arabic word needs two English words, add a context: `t("العنوان|subject")` shows «العنوان» in Arabic
 * and the "العنوان|subject" entry in English.
 *
 * Server components: `const { t, locale } = await getI18n()` from "@/lib/i18n/server".
 * Client components: `const { t, locale } = useI18n()` from "@/lib/i18n/client".
 * English entries live in ./en/<area>.ts.
 */
import { EN } from "./en";

export type Locale = "ar" | "en";
export const LOCALES: Locale[] = ["ar", "en"];
export const DEFAULT_LOCALE: Locale = "ar";
/** Cookie that remembers the chosen language on this device. */
export const LOCALE_COOKIE = "madar-lang";

export const isLocale = (v: unknown): v is Locale => v === "ar" || v === "en";
export const dirOf = (l: Locale): "rtl" | "ltr" => (l === "en" ? "ltr" : "rtl");
/** BCP-47 tag for Intl / toLocaleString: Latin digits and the Gregorian calendar in both languages. */
export const intlLocale = (l: Locale) => (l === "en" ? "en-GB" : "ar-SA-u-nu-latn-ca-gregory");

export type Vars = Record<string, string | number>;
export type T = (ar: string, vars?: Vars) => string;

const CONTEXT = /\|[a-z]+$/;

export function translate(locale: Locale, ar: string, vars?: Vars): string {
  const s = locale === "en" ? (EN[ar] ?? ar.replace(CONTEXT, "")) : ar.replace(CONTEXT, "");
  return vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : s;
}

export const makeT =
  (locale: Locale): T =>
  (ar, vars) =>
    translate(locale, ar, vars);
