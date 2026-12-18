import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";
import { BackLink, Card, PageHeader } from "@/components/ui";
import { EventForm } from "../EventForm";

export const metadata: Metadata = { title: "فعالية جديدة" };

export default async function NewEventPage() {
  await requireStaff("/app/events/new");
  return (
    <>
      <BackLink href="/app/events">البرامج والفعاليات</BackLink>
      <PageHeader title="فعالية جديدة" subtitle="برنامج، فعالية، ورشة عمل أو جلسة حوارية." />
      <Card>
        <EventForm defaults={{ registration_open: true, auto_accept: true, mode: "in_person", kind: "event" }} />
      </Card>
    </>
  );
}
