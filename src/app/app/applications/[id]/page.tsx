import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { adminDb } from "@/lib/supabase/admin";
import { ChevronLeft, CircleCheck, Info } from "lucide-react";
import { Badge, PageHeader, formatDateTime, type Tone } from "@/components/ui";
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
  full_name: "الاسم الكامل", name_en: "الاسم بالإنجليزية", national_id: "رقم الهوية أو الإقامة", birth_date: "تاريخ الميلاد",
  gender: "الجنس", newsletter: "النشرة الإخبارية", email: "البريد الإلكتروني", phone: "الجوال", city: "المدينة", job_title: "المسمى الوظيفي",
  employer: "جهة العمل", sector: "القطاع", cx_experience: "الخبرة في تجربة العميل", linkedin: "لينكدإن", motivation: "سبب الانضمام",
  org_name: "اسم المنشأة", cr_number: "الرقم الموحد", employees: "عدد الموظفين", contact_name: "مسؤول التواصل", contact_title: "المنصب",
  membership_number: "رقم العضوية",
};
// Design v2 status tones (soft tint + dot + word).
const TONE: Record<(typeof APPLICATION_STATUS)[string]["tone"], Tone> = { amber: "warning", blue: "info", green: "success", slate: "neutral", violet: "brand" };
const LTR = new Set(["email", "phone", "linkedin", "cr_number", "membership_number", "national_id", "birth_date", "name_en"]);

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

  const status = APPLICATION_STATUS[app.status];

  return (
    <div className="detail-grid">
      <PageHeader
        crumbs={
          <nav aria-label={t("مسار التنقل")} className="flex min-w-0 items-center gap-1.5 text-sm text-fg-3">
            <Link href="/app/applications" className="font-medium text-fg-brand hover:underline">{t("طلبات العضوية")}</Link>
            <ChevronLeft aria-hidden className="size-4 shrink-0 [&:dir(ltr)]:-scale-x-100" strokeWidth={1.75} />
            <span aria-current="page" className="truncate">{app.applicant_name}</span>
          </nav>
        }
        title={app.applicant_name}
        subtitle={<>{app.kind === "renewal" ? t("تجديد") : t("عضوية جديدة")} · {planName} · <span className="num">{formatDateTime(app.created_at, locale)}</span></>}
        action={
          <>
            {app.is_demo && <DemoBadge />}
            <Badge tone={status ? TONE[status.tone] : "neutral"}>{status ? t(status.label) : app.status}</Badge>
          </>
        }
      />

      <div className="flex flex-wrap items-start gap-4">
        <div className="flex min-w-0 flex-[999_1_520px] flex-col gap-4">
          {plan?.requires_board_approval && (
            <p className="flex items-center gap-2 rounded-lg bg-info-bg px-4 py-3 text-sm text-info-fg">
              <Info aria-hidden className="size-4 shrink-0" strokeWidth={1.75} />
              {app.board_approved_at ? t("هذه العضوية تتطلب موافقة مجلس الإدارة — تمت الموافقة.") : t("هذه العضوية تتطلب موافقة مجلس الإدارة.")}
            </p>
          )}

          {app.status === "completed" && app.membership_id && (
            <Link href={`/app/members/${app.membership_id}`} className="flex items-center gap-2 rounded-lg bg-success-bg px-4 py-3 text-sm font-medium text-success-fg hover:underline">
              <CircleCheck aria-hidden className="size-4 shrink-0" strokeWidth={1.75} />
              {t("العضوية مفعّلة — فتح سجل العضو ←")}
            </Link>
          )}
          {app.status === "rejected" && (
            <section className="card card__body flex flex-col gap-1">
              <h2 className="card__title">{t("معتذر عنه")}</h2>
              <p className="text-fg-2">{app.rejected_reason}</p>
            </section>
          )}

          {fields.length > 0 && (
            <section className="card card__body flex flex-col gap-1">
              <h2 className="card__title">{t("بيانات الطلب")}</h2>
              <dl className="grid grid-cols-[minmax(110px,auto)_minmax(0,1fr)]">
                {fields.map(([k, v]) => (
                  <div key={k} className="col-span-2 grid grid-cols-subgrid gap-x-4 border-b border-line py-2.5 text-sm last:border-0">
                    <dt className="text-fg-3">{t(LABELS[k])}</dt>
                    <dd className="min-w-0 text-start">{v === true ? t("نعم") : LTR.has(k) ? <span className="ltr break-all">{String(v)}</span> : String(v)}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          {history && history.length > 0 && (
            <section className="card overflow-hidden">
              <h2 className="card__title px-5 pb-3 pt-5">{t("السجل")}</h2>
              <div className="ds-table-wrap rounded-none border-t border-line">
                <table className="ds-table">
                  <tbody>
                    {history.map((h) => (
                      <tr key={h.id}>
                        <td className="mono text-[13px]">{h.action}</td>
                        <td className="num text-end text-[13px] text-fg-2">{formatDateTime(h.created_at, locale)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>

        <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-4">
          <ReviewPanel
            id={app.id}
            status={app.status}
            byAgreement={plan?.price_sar === null && app.agreed_amount_sar === null}
            canBoard={staff.role === "board" || staff.role === "admin"}
            isAdmin={staff.role === "admin"}
            canConfirmPayment={staff.role === "admin" || staff.role === "finance"}
          />

          {payment && (
            <section className="card card__body flex flex-col gap-1">
              <h2 className="card__title">{t("الدفع")}</h2>
              <p className="text-sm text-fg-2">
                <span className="num">{t("{amount} ريال", { amount: Number(payment.amount_sar).toLocaleString(intl) })}</span> —{" "}
                {payment.status === "paid"
                  ? t("مدفوع ({method})", { method: payment.provider === "mock" ? t("دفع تجريبي") : payment.provider === "tap" ? "Tap" : payment.provider === "manual" ? t("تأكيد يدوي") : (payment.provider ?? "") })
                  : t("بانتظار الدفع")}
              </p>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
