import type { Metadata } from "next";
import { Award } from "lucide-react";
import { notFound } from "next/navigation";
import { requireMembersAccess } from "@/lib/auth";
import { adminDb } from "@/lib/supabase/admin";
import { BackLink, Card, formatDate, formatDateTime } from "@/components/ui";
import { riyadhToday } from "@/features/memberships/activeCount";
import { daysBetween, type RegisterStatus } from "@/features/members/register";
import { DaysLeft, DemoBadge, StatusBadge } from "@/features/members/ui";
import { certificatesForMember } from "@/features/events/service";
import { cpdHoursInYear } from "@/features/certificates/template";
import Link from "next/link";
import { getI18n } from "@/lib/i18n/server";
import type { T } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("تفاصيل العضو") };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PAYMENT_STATUS: Record<string, string> = { pending: "بانتظار الدفع", paid: "مدفوع", failed: "فشل", refunded: "مسترد" };

/** CPD hours in the page language (same Arabic wording as `hoursLabel` in features/certificates/template). */
function hours(t: T, h: number): string {
  const n = Number.isInteger(h) ? String(h) : h.toFixed(1);
  if (h === 1) return t("ساعة واحدة");
  if (h === 2) return t("ساعتان");
  return h >= 3 && h <= 10 ? t("{n} ساعات", { n }) : t("{n} ساعة", { n });
}

function Row({ label, value, ltr }: { label: string; value: React.ReactNode; ltr?: boolean }) {
  if (value === null || value === undefined || value === "") return null;
  return (
    <div className="flex justify-between gap-4 border-b border-slate-100 py-2 last:border-0">
      <dt className="text-slate-500">{label}</dt>
      <dd className={ltr ? "ltr text-start font-medium" : "text-start font-medium"}>{value}</dd>
    </div>
  );
}

export default async function MemberPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  await requireMembersAccess(`/app/members/${id}`);
  const { t, locale, intl } = await getI18n();
  const db = adminDb();
  const { data: reg } = await db.from("membership_register").select("*").eq("membership_id", id).maybeSingle();
  if (!reg) notFound();

  const [{ data: member }, { data: org }, { data: payments }, { data: history }] = await Promise.all([
    reg.member_id ? db.from("members").select("*").eq("id", reg.member_id).maybeSingle() : Promise.resolve({ data: null }),
    reg.organization_id ? db.from("organizations").select("*").eq("id", reg.organization_id).maybeSingle() : Promise.resolve({ data: null }),
    db.from("payments").select("id, amount_sar, status, provider, paid_at, created_at").eq("membership_id", id).order("created_at", { ascending: false }),
    db.from("audit_log").select("id, action, created_at").eq("entity", "memberships").eq("entity_id", id).order("created_at", { ascending: false }).limit(20),
  ]);
  const days = reg.ends_at ? daysBetween(riyadhToday(), reg.ends_at) : null;
  const certs = reg.member_id ? await certificatesForMember(reg.member_id) : [];
  const year = Number(riyadhToday().slice(0, 4));
  const cpdThisYear = cpdHoursInYear(certs, year);

  return (
    <div className="detail-grid">
      <BackLink href="/app/members">{t("الأعضاء")}</BackLink>

      <Card>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-xl font-bold">{reg.holder_name}</h1>
            <p className="text-sm text-slate-500">
              <span className="ltr font-mono">{reg.membership_number}</span> · {reg.plan_name_ar}
              {" · "}{reg.plan_kind === "organization" ? t("منشأة") : t("فرد")}
            </p>
          </div>
          <StatusBadge status={reg.register_status as RegisterStatus} />
        </div>
        {reg.is_demo && <p className="mt-3"><DemoBadge /></p>}
        {days !== null && (
          <p className={days <= 60 ? "mt-3 rounded-xl bg-amber-50 p-3 text-amber-900" : "mt-3 rounded-xl bg-slate-50 p-3 text-slate-700"}>
            <DaysLeft days={days} /> — {t("تاريخ الانتهاء {date}", { date: formatDate(reg.ends_at, locale) })}
          </p>
        )}
      </Card>

      <Card>
        <h2 className="mb-2 text-lg font-bold">{org ? t("بيانات المنشأة") : t("بيانات العضو")}</h2>
        <dl>
          {org ? (
            <>
              <Row label={t("اسم المنشأة")} value={org.name} />
              <Row label={t("السجل التجاري")} value={org.cr_number} ltr />
              <Row label={t("القطاع")} value={org.sector} />
              <Row label={t("المدينة")} value={org.city} />
              <Row label={t("مسؤول التواصل")} value={org.contact_name} />
              <Row label={t("البريد")} value={org.contact_email} ltr />
              <Row label={t("الجوال")} value={org.contact_phone} ltr />
            </>
          ) : (
            <>
              <Row label={t("الاسم")} value={member?.full_name} />
              <Row label={t("المسمى الوظيفي")} value={member?.job_title} />
              <Row label={t("المدينة")} value={member?.city} />
              <Row label={t("البريد")} value={member?.email} ltr />
              <Row label={t("الجوال")} value={member?.phone} ltr />
            </>
          )}
        </dl>
      </Card>

      <Card>
        <h2 className="mb-2 text-lg font-bold">{t("العضوية")}</h2>
        <dl>
          <Row label={t("نوع العضوية")} value={reg.plan_name_ar} />
          <Row label={t("رقم العضوية")} value={reg.membership_number} ltr />
          <Row label={t("تاريخ البداية")} value={reg.starts_at ? formatDate(reg.starts_at, locale) : null} />
          <Row label={t("تاريخ الانتهاء")} value={reg.ends_at ? formatDate(reg.ends_at, locale) : null} />
          <Row label={t("تذكيرات التجديد")} value={reg.reminder_count ? t("{n} — آخرها {date}", { n: reg.reminder_count, date: formatDateTime(reg.last_reminder_at, locale) }) : t("لم يُرسل تذكير")} />
        </dl>
      </Card>

      <Card>
        <h2 className="mb-2 text-lg font-bold">{t("المدفوعات")}</h2>
        {(payments ?? []).length === 0 ? (
          <p className="text-slate-500">{t("لا توجد مدفوعات.")}</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {(payments ?? []).map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 py-2">
                <span>{Number(p.amount_sar).toLocaleString(intl)} {t("ريال")}</span>
                <span className="text-sm text-slate-500">
                  {PAYMENT_STATUS[p.status] ? t(PAYMENT_STATUS[p.status]) : p.status}
                  {p.paid_at ? ` · ${formatDate(p.paid_at, locale)}` : ""}
                  {p.provider === "mock" ? ` · ${t("دفع تجريبي")}` : p.provider === "demo" ? ` · ${t("تجريبي")}` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {reg.member_id && (
        <Card>
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-lg font-bold">{t("الشهادات والتطوير المهني")}</h2>
            <div className="text-end">
              <p className="font-latin text-3xl font-black text-cyan-300">{cpdThisYear}</p>
              <p className="text-xs text-mist">{t("ساعة CPD في {year}", { year })}</p>
            </div>
          </div>
          {certs.length === 0 ? (
            <p className="mt-2 text-slate-500">{t("ما فيه شهادات للحين.")}</p>
          ) : (
            <ul className="mt-3 divide-y divide-night-700">
              {certs.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{c.program_title}</span>
                    <span className="text-sm text-slate-500">{formatDate(c.event_date, locale)} · {hours(t, Number(c.cpd_hours))}</span>
                  </span>
                  <Link href={`/verify/${c.verify_code}`} className="shrink-0 text-sm text-cyan-300 underline"><Award aria-hidden className="inline size-4 align-[-2px]" strokeWidth={1.75} /> {t("الشهادة")}</Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {(history ?? []).length > 0 && (
        <Card>
          <h2 className="mb-2 text-lg font-bold">{t("السجل")}</h2>
          <ul className="space-y-1 text-sm">
            {(history ?? []).map((h) => (
              <li key={h.id} className="flex justify-between gap-3">
                <span className="ltr font-mono">{h.action}</span>
                <span className="text-slate-500">{formatDateTime(h.created_at, locale)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
