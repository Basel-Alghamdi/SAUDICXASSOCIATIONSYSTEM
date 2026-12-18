import { Logo } from "@/components/ui";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentStaff, safeNextPath } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { createUserClient } from "@/lib/supabase/server";
import { LoginForm } from "./LoginForm";
import { getI18n } from "@/lib/i18n/server";
import { LocaleProvider } from "@/lib/i18n/client";
import { dirOf } from "@/lib/i18n";
import { LanguageSwitch } from "@/components/LanguageSwitch";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: { absolute: `${t("تسجيل الدخول")} · ${t("جمعية تجربة العميل")}` } };
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; setup?: string }> }) {
  const { next: rawNext } = await searchParams;
  const next = safeNextPath(rawNext);
  const configured = isSupabaseConfigured();
  if (configured && (await getCurrentStaff())) redirect(next);
  // Logged in, but no active staff profile: explain instead of silently showing the form again.
  const inactive = configured && Boolean((await (await createUserClient()).auth.getUser()).data.user);
  const { t, locale } = await getI18n();

  return (
    <LocaleProvider locale={locale}>
    <main lang={locale} dir={dirOf(locale)} className="relative flex min-h-dvh items-center justify-center ds-glow p-4">
      <LanguageSwitch className="absolute end-4 top-4" />
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <h1 className="sr-only">{t("مدار")}</h1>
          <Logo sub={t("جمعية تجربة العميل")} className="scale-125" />
        </div>
        <div className="rounded-3xl border border-night-700 bg-night-900/90 p-6">
          {inactive && (
            <p role="alert" className="mb-4 rounded-xl bg-amber-50 p-3 text-amber-900">
              {t("حسابك غير مفعّل في المنصة. تواصل مع مسؤول الجمعية.")}
            </p>
          )}
          {configured ? (
            <LoginForm next={next} />
          ) : (
            <p className="text-slate-700">
              {t("المنصة غير مهيّأة بعد. أضف إعدادات Supabase في ملف")} <span className="ltr font-mono text-sm">.env</span> {t("ثم أعد التشغيل.")}
            </p>
          )}
        </div>
        <p className="mt-4 text-center text-slate-600">
          {t("تبغى تنضم للجمعية؟")} <a href="/join" className="font-semibold text-cyan-300 underline">{t("قدّم طلب عضوية")}</a>
        </p>
      </div>
    </main>
    </LocaleProvider>
  );
}
