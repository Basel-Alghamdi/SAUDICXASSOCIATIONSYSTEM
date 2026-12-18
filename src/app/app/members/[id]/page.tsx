import type { Metadata } from "next";
import { Award, ChevronLeft, IdCard } from "lucide-react";
import { notFound } from "next/navigation";
import { requireMembersAccess } from "@/lib/auth";
import { adminDb } from "@/lib/supabase/admin";
import { Badge, Card, btn, cx, formatDate, formatDateTime, type Tone } from "@/components/ui";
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
const PAYMENT_STATUS: Record<string, { label: string; tone: Tone }> = {
  pending: { label: "بانتظار الدفع", tone: "warning" },
  paid: { label: "مدفوع", tone: "success" },
  failed: { label: "فشل", tone: "danger" },
  refunded: { label: "مسترد", tone: "neutral" },
};
/** Plain words for the membership's own history entries (the code stays visible beside them). */
const ACTION_LABEL: Record<string, string> = {
  "membership.activated": "تفعيل العضوية",
  "membership.renewed": "تجديد العضوية",
  "risk.invited_to_event": "دعوة لفعالية",
  "risk.personal_email": "إيميل شخصي",
  "member_card.issued": "إصدار بطاقة المنتسب",
  "member_photo.uploaded": "رفع صورة العضو",
};

/** CPD hours in the page language (same Arabic wording as `hoursLabel` in features/certificates/template). */
function hours(t: T, h: number): string {
  const n = Number.isInteger(h) ? String(h) : h.toFixed(1);
  if (h === 1) return t("ساعة واحدة");
  if (h === 2) return t("ساعتان");
  return h >= 3 && h <= 10 ? t("{n} ساعات", { n }) : t("{n} ساعة", { n });
}

/** One line of a definition list: a 140px label column and the value (LTR values isolated on one line). */
function Row({ label, value, ltr, className }: { label: string; value: React.ReactNode; ltr?: boolean; className?: string }) {
  if (value === null || value === undefined || value === "") return null;
  return (
    <div className="grid grid-cols-[minmax(0,140px)_minmax(0,1fr)] gap-4 border-b border-line py-3 text-sm leading-[22px] last:border-0">
      <dt className="text-fg-2">{label}</dt>
      <dd className={className}>{ltr ? <span dir="ltr" className="ltr [overflow-wrap:anywhere]">{value}</span> : value}</dd>
    </div>
  );
}

export default async function MemberPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const staff = await requireMembersAccess(`/app/members/${id}`);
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
  const today = riyadhToday();
  const days = reg.ends_at ? daysBetween(today, reg.ends_at) : null;
  const certs = reg.member_id ? await certificatesForMember(reg.member_id) : [];
  const year = Number(today.slice(0, 4));
  const cpdThisYear = cpdHoursInYear(certs, year);
  const status = reg.register_status as RegisterStatus;

  // Share of the membership period already used (the bar under «مدة العضوية»).
  const span = reg.starts_at && reg.ends_at ? Date.parse(reg.ends_at) - Date.parse(reg.starts_at) : 0;
  const used = span > 0 ? Math.min(1, Math.max(0, (Date.parse(`${today}T00:00:00Z`) - Date.parse(reg.starts_at)) / span)) : null;
  const barTone = status === "expired" ? "bg-danger-dot" : status === "expiring" ? "bg-warning-dot" : "bg-chart-fill";
  const name: string = reg.holder_name ?? "";

  return (
    <div className="detail-grid">
      <nav aria-label={t("مسار التنقل")} className="mb-2 flex min-w-0 items-center gap-1.5 text-sm text-fg-3">
        <Link href="/app/members" className="font-medium text-fg-brand hover:underline">{t("الأعضاء")}</Link>
        <ChevronLeft aria-hidden className="size-4 shrink-0 [&:dir(ltr)]:-scale-x-100" strokeWidth={1.75} />
        <span aria-current="page" className="truncate">{name}</span>
      </nav>

      <header className="mb-2 flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-full bg-selected text-[22px] font-semibold text-fg-brand">
            {Array.from(name.trim())[0] ?? "؟"}
          </span>
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h1 className="page-header__title">{name}</h1>
              <StatusBadge status={status} />
              {reg.is_demo && <DemoBadge />}
            </div>
            <p className="text-sm text-fg-2">
              {reg.membership_number && <><span className="mono">{reg.membership_number}</span> · </>}
              {reg.plan_name_ar} · {reg.plan_kind === "organization" ? t("منشأة") : t("فرد")}
            </p>
          </div>
        </div>
        {/* The member card is issued from «قالب المنتسب» (admins), with this member preselected. */}
        {staff.role === "admin" && (status === "active" || status === "expiring") && (
          <Link href={`/app/settings/certificate/member-card?m=${id}`} className={btn.secondary}>
            <IdCard aria-hidden className="size-4" strokeWidth={1.75} />
            {t("بطاقة المنتسب")}
          </Link>
        )}
      </header>

      <div className="flex flex-wrap items-start gap-4">
        <div className="flex min-w-0 flex-[999_1_520px] flex-col gap-4">
          <section className="card">
            <div className="card__body">
              <h2 className="card__title mb-1">{org ? t("بيانات المنشأة") : t("بيانات العضو")}</h2>
              <dl>
                {org ? (
                  <>
                    <Row label={t("اسم المنشأة")} value={org.name} />
                    <Row label={t("السجل التجاري")} value={org.cr_number} ltr className="num" />
                    <Row label={t("القطاع")} value={org.sector} />
                    <Row label={t("المدينة")} value={org.city} />
                    <Row label={t("مسؤول التواصل")} value={org.contact_name} />
                    <Row label={t("البريد")} value={org.contact_email} ltr />
                    <Row label={t("الجوال")} value={org.contact_phone} ltr className="num" />
                  </>
                ) : (
                  <>
                    <Row label={t("الاسم")} value={member?.full_name} />
                    <Row label={t("المسمى الوظيفي")} value={member?.job_title} />
                    <Row label={t("المدينة")} value={member?.city} />
                    <Row label={t("البريد")} value={member?.email} ltr />
                    <Row label={t("الجوال")} value={member?.phone} ltr className="num" />
                  </>
                )}
              </dl>
            </div>
            <div className="card__body border-t border-line">
              <h2 className="card__title mb-1">{t("العضوية")}</h2>
              <dl>
                <Row label={t("نوع العضوية")} value={reg.plan_name_ar} />
                <Row label={t("رقم العضوية")} value={reg.membership_number} className="mono" />
                <Row label={t("تاريخ البداية")} value={reg.starts_at ? formatDate(reg.starts_at, locale) : null} className="num" />
                <Row label={t("تاريخ الانتهاء")} value={reg.ends_at ? formatDate(reg.ends_at, locale) : null} className="num" />
                <Row
                  label={t("تذكيرات التجديد")}
                  value={reg.reminder_count ? t("{n} — آخرها {date}", { n: reg.reminder_count, date: formatDateTime(reg.last_reminder_at, locale) }) : t("لم يُرسل تذكير")}
                  className={reg.reminder_count ? "num" : "text-fg-2"}
                />
              </dl>
            </div>
          </section>

          <Card title={t("المدفوعات")}>
            {(payments ?? []).length === 0 ? (
              <p className="text-sm text-fg-3">{t("لا توجد مدفوعات.")}</p>
            ) : (
              <ul className="-mt-1 flex flex-col gap-2">
                {(payments ?? []).map((p) => {
                  const st = PAYMENT_STATUS[p.status];
                  const meta = [
                    p.paid_at ? formatDate(p.paid_at, locale) : "",
                    p.provider === "mock" ? t("دفع تجريبي") : p.provider === "demo" ? t("تجريبي") : "",
                  ].filter(Boolean);
                  return (
                    <li key={p.id} className="flex flex-wrap items-center justify-between gap-4 rounded-[10px] bg-subtle px-4 py-3.5">
                      <div className="flex flex-col gap-0.5">
                        <span className="num text-lg font-semibold">{Number(p.amount_sar).toLocaleString(intl)} {t("ريال")}</span>
                        {meta.length > 0 && <span className="num text-[13px] text-fg-3">{meta.join(" · ")}</span>}
                      </div>
                      <Badge tone={st?.tone ?? "neutral"}>{st ? t(st.label) : p.status}</Badge>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          {(history ?? []).length > 0 && (
            <Card title={t("السجل")}>
              <ol className="-mt-1 flex flex-col gap-4">
                {(history ?? []).map((h) => {
                  const label = ACTION_LABEL[h.action];
                  return (
                    <li key={h.id} className="flex items-start gap-3.5">
                      <span aria-hidden className="mt-1.5 size-2.5 shrink-0 rounded-full bg-action ring-4 ring-selected" />
                      <div className="flex min-w-0 flex-col gap-0.5">
                        {label && <span className="text-sm font-medium">{t(label)}</span>}
                        <span className={cx("text-[13px]", label ? "text-fg-3" : "text-fg-2")}>
                          <span className="mono">{h.action}</span> · <span className="num">{formatDateTime(h.created_at, locale)}</span>
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </Card>
          )}
        </div>

        <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-4">
          {days !== null && (
            <Card title={t("مدة العضوية")}>
              <div className="-mt-1 flex flex-col gap-3">
                {days > 0 ? (
                  <p className="num text-[28px] font-semibold leading-9">
                    {days} <span className="text-[15px] font-medium text-fg-2">{t("يوم متبقي")}</span>
                  </p>
                ) : (
                  <p className={cx("text-xl font-semibold leading-9", days < 0 ? "text-danger-fg" : "text-warning-fg")}>
                    <DaysLeft days={days} />
                  </p>
                )}
                {used !== null && (
                  <div aria-hidden className="h-2 rounded bg-chart-track">
                    <div className={cx("h-2 min-w-2 rounded", barTone)} style={{ width: `${Math.round(used * 100)}%` }} />
                  </div>
                )}
                <div className="num flex justify-between gap-3 text-[13px] text-fg-3">
                  <span>{reg.starts_at ? formatDate(reg.starts_at, locale) : ""}</span>
                  <span>{reg.ends_at ? formatDate(reg.ends_at, locale) : ""}</span>
                </div>
              </div>
            </Card>
          )}

          {reg.member_id && (
            <Card title={t("الشهادات والتطوير المهني")}>
              <div className="-mt-1 flex flex-col gap-3">
                <p className="num text-[28px] font-semibold leading-9">
                  {cpdThisYear} <span className="text-[15px] font-medium text-fg-2">{t("ساعة CPD في {year}", { year })}</span>
                </p>
                {certs.length === 0 ? (
                  <div className="flex items-center gap-3 rounded-[10px] bg-subtle px-4 py-3.5 text-sm text-fg-2">
                    <Award aria-hidden className="size-4 shrink-0 text-fg-3" strokeWidth={1.75} />
                    <span>{t("ما فيه شهادات للحين.")}</span>
                  </div>
                ) : (
                  <ul className="divide-y divide-line">
                    {certs.map((c) => (
                      <li key={c.id} className="flex items-center justify-between gap-3 py-2.5">
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium">{c.program_title}</span>
                          <span className="num text-[13px] text-fg-3">{formatDate(c.event_date, locale)} · {hours(t, Number(c.cpd_hours))}</span>
                        </span>
                        <Link href={`/verify/${c.verify_code}`} className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-fg-brand hover:underline">
                          <Award aria-hidden className="size-4" strokeWidth={1.75} />
                          {t("الشهادة")}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
