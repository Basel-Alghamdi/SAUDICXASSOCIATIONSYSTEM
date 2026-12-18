import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { btn, cx, formatDate } from "@/components/ui";
import { adminDb } from "@/lib/supabase/admin";
import { APPLICATION_STATUS, journeyStep } from "@/features/membership/journey";
import { getApplicationByToken, getPlan } from "@/features/membership/service";
import { ShareCardStudio } from "@/features/social/ShareCardStudio";

export const metadata: Metadata = { title: "حالة طلب العضوية" };
export const dynamic = "force-dynamic";

const STEPS = ["استلام الطلب", "المراجعة", "الدفع", "التفعيل"];

export default async function StatusPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ new?: string; paid?: string }> }) {
  const { token } = await params;
  const sp = await searchParams;
  const app = await getApplicationByToken(token);
  if (!app) notFound();
  const plan = await getPlan({ id: app.plan_id });
  const step = journeyStep(app.status);
  const st = APPLICATION_STATUS[app.status] ?? { label: app.status };
  const { data: ms } = app.membership_id
    ? await adminDb().from("memberships").select("membership_number, ends_at").eq("id", app.membership_id).maybeSingle()
    : { data: null };

  return (
    <div className="mx-auto max-w-xl space-y-4">
      {sp.new && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900">
          <p className="font-bold">تم استلام طلبك</p>
          <p className="mt-1">أرسلنا لك بريداً فيه رابط هذه الصفحة لمتابعة طلبك.</p>
        </div>
      )}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <p className="text-sm text-slate-500">{app.kind === "renewal" ? "تجديد عضوية" : "طلب عضوية"} {plan?.name_ar}</p>
        <h1 className="mt-1 text-xl font-bold">{app.applicant_name}</h1>
        <p className="mt-2 inline-block rounded-full bg-slate-100 px-3 py-1 text-sm font-semibold">{st.label}</p>
        <ol className="mt-5 grid grid-cols-4 gap-1 text-center text-xs font-semibold">
          {STEPS.map((s, i) => (
            <li key={s} className={cx("rounded-lg px-1 py-2", i < step ? "bg-emerald-100 text-emerald-900" : i === step ? "bg-sky-100 text-sky-900" : "bg-slate-100 text-slate-500")}>
              {s}
            </li>
          ))}
        </ol>

        {app.status === "awaiting_payment" && (
          <Link href={`/join/pay/${app.public_token}`} className={`${btn.primary} mt-5 w-full text-lg`}>إكمال الدفع</Link>
        )}
        {app.status === "rejected" && app.rejected_reason && <p className="mt-4 text-slate-700">{app.rejected_reason}</p>}
        {app.status === "completed" && ms && (
          <div className="mt-5 rounded-xl bg-emerald-50 p-4 text-emerald-950">
            <p className="text-lg font-bold">{sp.paid ? "تم الدفع وتفعيل عضويتك" : "عضويتك مفعّلة"}</p>
            <p className="mt-1">رقم العضوية: <strong className="ltr">{ms.membership_number}</strong></p>
            <p>سارية حتى: <strong>{formatDate(ms.ends_at)}</strong></p>
            <p className="mt-1 text-sm">أرسلنا لك رسالة ترحيب على بريدك.</p>
          </div>
        )}
      </div>
      {app.status === "completed" && ms && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-bold">شارك انضمامك</h2>
          <p className="mb-4 mt-1 text-sm text-slate-600">صمّم بطاقة بتصاميم الجمعية وشاركها على لينكدإن والشبكات الاجتماعية.</p>
          <ShareCardStudio name={app.applicant_name ?? ""} plan={plan?.name_ar ?? ""} organization={plan?.kind === "organization"} defaultMessage="proud" />
        </section>
      )}
    </div>
  );
}
