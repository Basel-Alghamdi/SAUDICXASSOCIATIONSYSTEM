import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";
import { BackLink, Card, PageHeader } from "@/components/ui";
import { EventForm } from "../EventForm";
import { getI18n } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("فعالية جديدة") };
}

export default async function NewEventPage() {
  await requireStaff("/app/events/new");
  const { t } = await getI18n();
  return (
    <>
      <BackLink href="/app/events">{t("البرامج والفعاليات")}</BackLink>
      <PageHeader title={t("فعالية جديدة")} subtitle={t("برنامج، فعالية، ورشة عمل أو جلسة حوارية.")} />
      <Card>
        <EventForm defaults={{ registration_open: true, auto_accept: true, mode: "in_person", kind: "event" }} />
      </Card>
    </>
  );
}
