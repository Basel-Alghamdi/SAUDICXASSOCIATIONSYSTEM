import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { NewTicketForm } from "./NewTicketForm";

export const metadata: Metadata = { title: "طلب جديد" };

export default async function NewTicketPage() {
  await requireStaff("/app/tickets/new");
  return (
    <div className="mx-auto max-w-xl">
      <PageHeader title="طلب جديد" subtitle="اطلب أي تعديل على المنصة، وبعد اعتماد المسؤول يتنفّذ تلقائياً." />
      <NewTicketForm />
    </div>
  );
}
