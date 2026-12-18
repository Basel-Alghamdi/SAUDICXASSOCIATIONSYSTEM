import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { paymentMode } from "@/lib/integrations/payments";
import { getApplicationByToken, getPlan, pendingPayment } from "@/features/membership/service";
import { PayButtons } from "./PayButtons";

export const metadata: Metadata = { title: "الدفع" };
export const dynamic = "force-dynamic";

export default async function PayPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ error?: string }> }) {
  const { token } = await params;
  const sp = await searchParams;
  const app = await getApplicationByToken(token);
  if (!app) notFound();
  if (app.status !== "awaiting_payment") redirect(`/join/status/${token}`);
  const [plan, payment] = await Promise.all([getPlan({ id: app.plan_id }), pendingPayment(app)]);
  if (!payment) redirect(`/join/status/${token}`);
  return (
    <div className="mx-auto max-w-md">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <p className="text-sm text-slate-500">{app.kind === "renewal" ? "تجديد عضوية" : "رسوم عضوية"}</p>
        <h1 className="mt-1 text-xl font-bold">{plan?.name_ar} — {app.applicant_name}</h1>
        <p className="mt-4 text-3xl font-bold text-brand-700">
          {Number(payment.amount_sar).toLocaleString("ar-SA-u-nu-latn")} <span className="text-lg">ريال</span>
        </p>
        <p className="text-sm text-slate-500">لمدة {plan?.duration_months ?? 12} شهراً</p>
        {sp.error && <p role="alert" className="mt-4 rounded-xl bg-rose-50 p-3 text-rose-800">{sp.error}</p>}
        <div className="mt-5">
          <PayButtons token={token} mode={paymentMode()} />
        </div>
      </div>
    </div>
  );
}
