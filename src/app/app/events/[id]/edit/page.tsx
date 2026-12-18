import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { getEvent } from "@/features/events/service";
import { isoToRiyadhLocal } from "@/features/events/model";
import { EventForm } from "../../EventForm";
import { Trail } from "../../Trail";
import { getI18n } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("تعديل الفعالية") };
}

export default async function EditEventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireStaff(`/app/events/${id}/edit`);
  const { t } = await getI18n();
  const ev = await getEvent(id);
  if (!ev) notFound();
  const { date, time } = isoToRiyadhLocal(ev.starts_at);
  const hours = ev.ends_at ? Math.round(((new Date(ev.ends_at).getTime() - new Date(ev.starts_at).getTime()) / 3600_000) * 10) / 10 : 2;
  return (
    <>
      <PageHeader
        crumbs={
          <Trail
            label={t("مسار التنقل")}
            items={[
              { href: "/app/events", label: t("البرامج والفعاليات") },
              { href: `/app/events/${id}`, label: ev.title },
            ]}
            current={t("تعديل الفعالية")}
          />
        }
        title={t("تعديل الفعالية")}
      />
      <EventForm
        id={id}
        defaults={{
          kind: ev.kind,
          title: ev.title,
          description: ev.description,
          date,
          time,
          duration_hours: String(hours),
          mode: ev.mode,
          location: ev.location ?? "",
          online_url: ev.online_url ?? "",
          capacity: ev.capacity ? String(ev.capacity) : "",
          cpd_hours: String(ev.cpd_hours),
          audience: ev.audience,
          registration_open: ev.registration_open,
          auto_accept: ev.auto_accept,
        }}
      />
    </>
  );
}
