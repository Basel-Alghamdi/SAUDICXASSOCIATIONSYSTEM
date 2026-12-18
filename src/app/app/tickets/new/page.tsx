import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { getI18n } from "@/lib/i18n/server";
import { Crumbs } from "../Crumbs";
import { NewTicketForm } from "./NewTicketForm";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("طلب جديد") };
}

export default async function NewTicketPage() {
  const staff = await requireStaff("/app/tickets/new");
  const { t } = await getI18n();
  // Admins see every request; everyone else sees their own (/app/tickets is for admins only).
  const back = staff.role === "admin" ? { href: "/app/tickets", label: t("طلبات التطوير") } : { href: "/app/tickets/mine", label: t("طلباتي") };
  return (
    <div>
      <PageHeader
        crumbs={<Crumbs label={t("مسار التنقل")} parent={back}>{t("طلب جديد")}</Crumbs>}
        title={t("طلب تطوير جديد")}
        subtitle={t("اطلب أي تعديل على المنصة، وبعد اعتماد المسؤول يتنفّذ تلقائياً.")}
      />
      <NewTicketForm cancelHref={back.href} />
    </div>
  );
}
