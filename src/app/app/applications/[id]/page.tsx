import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { adminDb } from "@/lib/supabase/admin";
import { BackLink, Card, formatDateTime } from "@/components/ui";
import { APPLICATION_STATUS } from "@/features/membership/journey";
import { getApplication, getPlan, pendingPayment } from "@/features/membership/service";
import { DemoBadge } from "@/features/members/ui";
import { ReviewPanel } from "./ReviewPanel";
import { getI18n } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("طلب عضوية") };
}

const LABELS: Record<string, string> = {
  full_name: "الاسم الكامل", email: "البريد الإلكتروني", phone: "الجوال", city: "المدينة", job_title: "المسمى الوظيفي",
  employer: "جهة العمل", sector: "القطاع", cx_experience: "الخبرة في تجربة العميل", linkedin: "لينكدإن", motivation: "سبب الانضمام",
  org_name: "اسم المنشأة", cr_number: "السجل التجاري", employees: "عدد الموظفين", contact_name: "مسؤول التواصل", contact_title: "المنصب",
  membership_number: "رقم العضوية",
};
const LTR = new Set(["email", "phone", "linkedin", "cr_number", "membership_number"]);

export default async function ApplicationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const staff = await requireStaff(`/app/applications/${id}`);
  if (!["admin", "board", "finance"].includes(staff.role)) redirect("/app");
  const { t, locale, intl } = await getI18n();
  const app = await getApplication(id);
  if (!app) notFound();
  const [plan, payment, { data: history }] = await Promise.all([
    getPlan({ id: app.plan_id }),
    pendingPayment(app),
    adminDb().from("audit_log").select("id, action, created_at").eq("entity", "applications").eq("entity_id", id).order("created_at"),
  ]);
  const fields = Object.entries(app.data).filter(([k, v]) => k in LABELS && v);
  const planName = locale === "en" && plan && "name_en" in plan && plan.name_en ? String(plan.name_en) : plan?.name_ar;

  return (
    <div className="detail-grid">
      <BackLink href="/app/applications">{t("طلبات العضوية")}</BackLink>
      <Card>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm text-slate-500">{app.kind === "renewal" ? t("تجديد") : t("عضوية جديدة")} · {planName} · {formatDateTime(app.created_at, locale)}</p>
            <h1 className="mt-1 text-xl font-bold">{app.applicant_name}</h1>
          </div>
          <span className="shrink-0 rounded-full bg-slate-100 px-3 py-1 text-sm font-semibold">{APPLICATION_STATUS[app.status] ? t(APPLICATION_STATUS[app.status].label) : app.status}</span>
        </div>
        {app.is_demo && <p className="mt-2"><DemoBadge /></p>}
        {plan?.requires_board_approval && <p className="mt-2 text-sm text-violet-800">{app.board_approved_at ? t("هذه العضوية تتطلب موافقة مجلس الإدارة — تمت الموافقة.") : t("هذه العضوية تتطلب موافقة مجلس الإدارة.")}</p>}
      </Card>

      {fields.length > 0 && (
        <Card>
          <h2 className="mb-2 text-lg font-bold">{t("بيانات الطلب")}</h2>
          <dl>
            {fields.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 border-b border-slate-100 py-2 last:border-0">
                <dt className="text-slate-500">{t(LABELS[k])}</dt>
                <dd className={LTR.has(k) ? "ltr break-all text-start font-medium" : "text-start font-medium"}>{String(v)}</dd>
              </div>
            ))}
          </dl>
        </Card>
      )}

      {payment && (
        <Card>
          <h2 className="mb-1 text-lg font-bold">{t("الدفع")}</h2>
          <p>
            {t("{amount} ريال", { amount: Number(payment.amount_sar).toLocaleString(intl) })} —{" "}
            {payment.status === "paid"
              ? t("مدفوع ({method})", { method: payment.provider === "mock" ? t("دفع تجريبي") : payment.provider === "tap" ? "Tap" : payment.provider === "manual" ? t("تأكيد يدوي") : (payment.provider ?? "") })
              : t("بانتظار الدفع")}
          </p>
        </Card>
      )}

      {app.status === "completed" && app.membership_id && (
        <Link href={`/app/members/${app.membership_id}`} className="block rounded-2xl border border-emerald-200 bg-emerald-50 p-4 font-semibold text-emerald-900">{t("العضوية مفعّلة — فتح سجل العضو ←")}</Link>
      )}
      {app.status === "rejected" && <Card><p className="font-semibold">{t("معتذر عنه")}</p><p className="mt-1 text-slate-700">{app.rejected_reason}</p></Card>}

      <ReviewPanel
        id={app.id}
        status={app.status}
        byAgreement={plan?.price_sar === null && app.agreed_amount_sar === null}
        canBoard={staff.role === "board" || staff.role === "admin"}
        isAdmin={staff.role === "admin"}
        canConfirmPayment={staff.role === "admin" || staff.role === "finance"}
      />

      <details className="rounded-2xl border border-slate-200 bg-white p-4">
        <summary className="cursor-pointer font-semibold text-slate-600">{t("السجل")}</summary>
        <ul className="mt-2 space-y-1 text-sm">
          {(history ?? []).map((h) => (
            <li key={h.id} className="flex justify-between gap-3"><span className="ltr font-mono">{h.action}</span><span className="text-slate-500">{formatDateTime(h.created_at, locale)}</span></li>
          ))}
        </ul>
      </details>
    </div>
  );
}
