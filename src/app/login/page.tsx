import { Logo } from "@/components/ui";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentStaff, safeNextPath } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { createUserClient } from "@/lib/supabase/server";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "تسجيل الدخول" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; setup?: string }> }) {
  const { next: rawNext } = await searchParams;
  const next = safeNextPath(rawNext);
  const configured = isSupabaseConfigured();
  if (configured && (await getCurrentStaff())) redirect(next);
  // Logged in, but no active staff profile: explain instead of silently showing the form again.
  const inactive = configured && Boolean((await (await createUserClient()).auth.getUser()).data.user);

  return (
    <main className="flex min-h-dvh items-center justify-center ds-glow p-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <h1 className="sr-only">مدار</h1>
          <Logo sub="جمعية تجربة العميل" className="scale-125" />
        </div>
        <div className="rounded-3xl border border-night-700 bg-night-900/90 p-6">
          {inactive && (
            <p role="alert" className="mb-4 rounded-xl bg-amber-50 p-3 text-amber-900">
              حسابك غير مفعّل في المنصة. تواصل مع مسؤول الجمعية.
            </p>
          )}
          {configured ? (
            <LoginForm next={next} />
          ) : (
            <p className="text-slate-700">
              المنصة غير مهيّأة بعد. أضف إعدادات Supabase في ملف <span className="ltr font-mono text-sm">.env</span> ثم أعد التشغيل.
            </p>
          )}
        </div>
        <p className="mt-4 text-center text-slate-600">
          تبغى تنضم للجمعية؟ <a href="/join" className="font-semibold text-cyan-300 underline">قدّم طلب عضوية</a>
        </p>
      </div>
    </main>
  );
}
