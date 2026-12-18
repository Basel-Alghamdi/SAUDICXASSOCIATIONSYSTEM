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
    <main className="flex min-h-dvh items-center justify-center bg-gradient-to-b from-brand-50 to-slate-50 p-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex size-16 items-center justify-center rounded-2xl bg-brand-700 text-3xl font-bold text-white">م</div>
          <h1 className="text-2xl font-bold">مدار</h1>
          <p className="text-slate-600">جمعية تجربة العميل</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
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
          تبغى تنضم للجمعية؟ <a href="/join" className="font-semibold text-brand-700 underline">قدّم طلب عضوية</a>
        </p>
      </div>
    </main>
  );
}
