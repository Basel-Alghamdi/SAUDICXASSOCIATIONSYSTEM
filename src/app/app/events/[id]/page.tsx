import type { Metadata } from "next";
import { MapPin, Pencil } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { BackLink, Card, Eyebrow, Stat, btn } from "@/components/ui";
import { certificatesForEvent, eventUrl, getEvent, listRegistrations } from "@/features/events/service";
import { AUDIENCES, EVENT_KINDS, EVENT_MODES, attendanceRate, formatEventDate, hasStarted, isPast, qualifiesForCertificate, seatsLeft } from "@/features/events/model";
import { DemoBadge } from "@/features/members/ui";
import { CopyLink, EventFlags, IssueCertificates, Registrations } from "./EventPanels";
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

  return (
    <>
      <BackLink href="/app/events">{t("البرامج والفعاليات")}</BackLink>
      <header className="mb-5">
        <Eyebrow>{t(EVENT_KINDS[ev.kind])} · {t(AUDIENCES[ev.audience])}</Eyebrow>
        <h1 className="text-2xl font-black sm:text-3xl">{ev.title}</h1>
        <p className="mt-1 text-mist">{formatEventDate(ev.starts_at, locale)}</p>
        <p className="flex items-center gap-1.5 text-mist"><MapPin aria-hidden className="size-4" strokeWidth={1.75} /> {ev.mode === "online" ? `${t(EVENT_MODES.online)}${ev.online_url ? ` — ${ev.online_url}` : ""}` : (ev.location ?? t("يحدد لاحقاً"))}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {ev.is_demo && <DemoBadge />}
          <Link href={`/app/events/${ev.id}/edit`} className={btn.ghost}><Pencil aria-hidden className="size-4" strokeWidth={1.75} /> {t("تعديل")}</Link>
        </div>
      </header>

      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label={t("المقبولون")} value={accepted.length} note={ev.capacity ? t("من {capacity} مقعد · متبقٍ {left}", { capacity: ev.capacity, left: seatsLeft(ev, accepted.length) ?? 0 }) : t("عدد مفتوح")} />
        <Stat label={t("بانتظار المراجعة")} value={regs.filter((r) => r.status === "pending").length} tone="cream" />
        <Stat label={t("قائمة الانتظار")} value={regs.filter((r) => r.status === "waitlisted").length} tone="violet" />
        <Stat label={t("نسبة الحضور")} value={t("{n}٪", { n: attendanceRate(accepted.length, attended) ?? 0 })} note={t("{n} حضروا", { n: attended })} tone="mint" />
      </div>

      {!past && (
        <Card className="mb-4">
          <h2 className="mb-2 font-black">{t("رابط التسجيل")}</h2>
          <p className="mb-3 text-sm text-mist">{t("شارك الرابط؛ أي شخص يقدر يسجّل منه بالاسم والإيميل والجوال.")}</p>
          <CopyLink url={eventUrl(ev)} />
          <div className="mt-4">
            <EventFlags eventId={ev.id} registrationOpen={ev.registration_open} autoAccept={ev.auto_accept} />
          </div>
        </Card>
      )}

      {ev.description && (
        <Card className="mb-4">
          <h2 className="mb-2 font-black">{t("عن الفعالية")}</h2>
          <p className="whitespace-pre-line text-mist">{ev.description}</p>
        </Card>
      )}

      {started && (
        <Card className="mb-4">
          <h2 className="font-black">{t("الشهادات")}</h2>
          <p className="mt-1 text-sm text-mist">
            {t("لكل من حضر فعلاً (مقبول + مسجّل حضوره).")} {ev.cpd_hours > 0 ? t("{n} ساعة تطوير مهني.", { n: ev.cpd_hours }) : t("ساعات التطوير: 0 (عدّلها من «تعديل»).")}
          </p>
          <p className="mt-2 text-sm">
            {t("مؤهّلون:")} <b className="font-latin">{qualifying}</b> · {t("صادرة:")} <b className="font-latin">{certs.length}</b>
          </p>
          {staff.role === "admin" ? (
            <div className="mt-3">
              <IssueCertificates eventId={ev.id} disabled={qualifying === 0 || qualifying === certs.length} />
            </div>
          ) : (
            <p className="mt-2 text-sm text-mist">{t("إصدار الشهادات للمسؤول.")}</p>
          )}
          <Link href="/app/settings/certificate" className="mt-3 inline-block text-sm text-cyan-300 underline">{t("قالب الشهادة")}</Link>
        </Card>
      )}

      <Registrations
        eventId={ev.id}
        started={started}
        regs={regs.map((r) => ({ id: r.id, name: r.name, email: r.email, phone: r.phone, is_member: r.is_member, status: r.status, checked_in_at: r.checked_in_at, is_demo: r.is_demo, cert: certByReg[r.email] ?? null }))}
      />
    </>
  );
}
