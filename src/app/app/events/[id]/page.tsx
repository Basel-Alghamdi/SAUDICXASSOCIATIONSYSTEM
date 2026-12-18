import type { Metadata } from "next";
import { Pencil } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { Badge, Card, PageHeader, btn } from "@/components/ui";
import { certificatesForEvent, eventUrl, getEvent, listRegistrations } from "@/features/events/service";
import { AUDIENCES, EVENT_KINDS, EVENT_MODES, attendanceRate, formatEventDate, hasStarted, isPast, qualifiesForCertificate, seatsLeft } from "@/features/events/model";
import { CopyLink, EventFlags, IssueCertificates, Registrations } from "./EventPanels";
import { Summary } from "../Summary";
import { Trail } from "../Trail";
import { getI18n } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("تفاصيل الفعالية") };
}
export const dynamic = "force-dynamic";

export default async function EventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const staff = await requireStaff(`/app/events/${id}`);
  const { t, locale } = await getI18n();
  const ev = await getEvent(id);
  if (!ev) notFound();
  const [regs, certs] = await Promise.all([listRegistrations(id), certificatesForEvent(id)]);
  const accepted = regs.filter((r) => r.status === "accepted");
  const attended = accepted.filter((r) => r.checked_in_at).length;
  const past = isPast(ev);
  const started = hasStarted(ev);
  const qualifying = regs.filter(qualifiesForCertificate).length;
  const certByReg = Object.fromEntries(certs.map((c) => [c.recipient_email, c.verify_code]));
  const place =
    ev.mode === "online"
      ? ev.online_url
        ? <bdi dir="ltr" className="[overflow-wrap:anywhere]">{ev.online_url}</bdi>
        : t(EVENT_MODES.online)
      : (ev.location ?? t("يحدد لاحقاً"));

  return (
    <>
      <PageHeader
        crumbs={<Trail label={t("مسار التنقل")} items={[{ href: "/app/events", label: t("البرامج والفعاليات") }]} current={ev.title} />}
        title={ev.title}
        subtitle={
          <span className="flex flex-col gap-1">
            <span>
              {formatEventDate(ev.starts_at, locale)} · {place}
            </span>
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] leading-5 text-fg-3">
              <span>{[t(EVENT_KINDS[ev.kind]), t(EVENT_MODES[ev.mode]), t(AUDIENCES[ev.audience]), ...(ev.is_demo ? [t("بيانات تجريبية")] : [])].join(" · ")}</span>
              {!past && !ev.registration_open && <Badge tone="warning">{t("التسجيل مغلق")}</Badge>}
            </span>
          </span>
        }
        action={
          <Link href={`/app/events/${ev.id}/edit`} className={btn.secondary}>
            <Pencil aria-hidden className="size-4" strokeWidth={1.75} />
            {t("تعديل")}
          </Link>
        }
      />

      <div className="flex flex-col gap-6">
        <Summary
          label={t("ملخص")}
          cells={[
            {
              label: t("المقبولون"),
              value: accepted.length,
              note: ev.capacity ? t("من {capacity} مقعد · متبقٍ {left}", { capacity: ev.capacity, left: seatsLeft(ev, accepted.length) ?? 0 }) : t("عدد مفتوح"),
            },
            { label: t("بانتظار المراجعة"), value: regs.filter((r) => r.status === "pending").length },
            { label: t("قائمة الانتظار"), value: regs.filter((r) => r.status === "waitlisted").length },
            { label: t("نسبة الحضور"), value: t("{n}٪", { n: attendanceRate(accepted.length, attended) ?? 0 }), note: t("{n} حضروا", { n: attended }) },
          ]}
        />

        {/* Main column: the registrations table. Side column (the inline-end side): link and settings, certificates, description. */}
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <Registrations
            eventId={ev.id}
            started={started}
            regs={regs.map((r) => ({ id: r.id, name: r.name, email: r.email, phone: r.phone, is_member: r.is_member, status: r.status, checked_in_at: r.checked_in_at, is_demo: r.is_demo, cert: certByReg[r.email] ?? null }))}
          />

          <div className="flex min-w-0 flex-col gap-6">
            {!past && (
              <Card title={t("رابط التسجيل")}>
                <p className="-mt-2 mb-3 text-sm text-fg-2">{t("شارك الرابط؛ أي شخص يقدر يسجّل منه بالاسم والإيميل والجوال.")}</p>
                <CopyLink url={eventUrl(ev)} />
                <div className="mt-5 border-t border-line pt-4">
                  <EventFlags eventId={ev.id} registrationOpen={ev.registration_open} autoAccept={ev.auto_accept} />
                </div>
              </Card>
            )}

            {started && (
              <Card title={t("الشهادات")}>
                <p className="-mt-2 text-sm text-fg-2">
                  {t("لكل من حضر فعلاً (مقبول + مسجّل حضوره).")} {ev.cpd_hours > 0 ? t("{n} ساعة تطوير مهني.", { n: ev.cpd_hours }) : t("ساعات التطوير: 0 (عدّلها من «تعديل»).")}
                </p>
                <p className="mt-3 text-sm text-fg-2">
                  {t("مؤهّلون:")} <b className="num font-semibold text-fg">{qualifying}</b> · {t("صادرة:")} <b className="num font-semibold text-fg">{certs.length}</b>
                </p>
                <div className="mt-4">
                  {staff.role === "admin" ? (
                    <IssueCertificates eventId={ev.id} disabled={qualifying === 0 || qualifying === certs.length} />
                  ) : (
                    <p className="text-sm text-fg-3">{t("إصدار الشهادات للمسؤول.")}</p>
                  )}
                </div>
                <Link href="/app/settings/certificate" className="mt-3 inline-block text-sm font-medium text-fg-brand hover:underline">{t("قالب الشهادة")}</Link>
              </Card>
            )}

            {ev.description && (
              <Card title={t("عن الفعالية")}>
                <p className="-mt-2 whitespace-pre-line text-sm leading-6 text-fg-2">{ev.description}</p>
              </Card>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
