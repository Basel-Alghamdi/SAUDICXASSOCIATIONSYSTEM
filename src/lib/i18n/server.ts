import "server-only";
import { cookies } from "next/headers";
import { DEFAULT_LOCALE, LOCALE_COOKIE, intlLocale, isLocale, makeT, type Locale } from "./index";

/** The language chosen on this device (cookie), Arabic by default. */
export async function getLocale(): Promise<Locale> {
  const v = (await cookies()).get(LOCALE_COOKIE)?.value;
  return isLocale(v) ? v : DEFAULT_LOCALE;
}

/** For server components: `const { t, locale } = await getI18n()`. */
export async function getI18n() {
  const locale = await getLocale();
  return { locale, t: makeT(locale), intl: intlLocale(locale) };
}
