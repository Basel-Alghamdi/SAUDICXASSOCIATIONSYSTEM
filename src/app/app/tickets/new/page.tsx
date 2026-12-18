import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { getI18n } from "@/lib/i18n/server";
import { NewTicketForm } from "./NewTicketForm";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("طلب جديد") };
}

export default async function NewTicketPage() {
  await requireStaff("/app/tickets/new");
  const { t } = await getI18n();
  return (
    <div className="mx-auto max-w-xl">
      <PageHeader title={t("طلب جديد")} subtitle={t("اطلب أي تعديل على المنصة، وبعد اعتماد المسؤول يتنفّذ تلقائياً.")} />
      <NewTicketForm />
    </div>
  );
}
