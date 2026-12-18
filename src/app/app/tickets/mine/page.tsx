import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { createUserClient } from "@/lib/supabase/server";
import { PageHeader, btn, cx } from "@/components/ui";
import type { TicketCardData } from "@/features/tickets/TicketCard";
import { getI18n } from "@/lib/i18n/server";
import { ScopeSwitch, TicketsTable } from "../TicketsTable";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("طلباتي") };
}

export default async function MyTicketsPage() {
  const staff = await requireStaff("/app/tickets/mine");
  const { t, locale } = await getI18n();
  const supabase = await createUserClient();
  const { data } = await supabase
    .from("tickets")
    .select("id, number, title, status, created_at, rejected_reason, closed_reason")
    .eq("requester_id", staff.userId)
    .order("created_at", { ascending: false })
    .limit(100);
  const tickets = (data ?? []) as TicketCardData[];
  // Admins reach this page from the «كل الطلبات / طلباتي» switch on the requests list; everyone else from the menu.
  const admin = staff.role === "admin";

  return (
    <div>
      <PageHeader
        title={admin ? t("طلبات التطوير") : t("طلباتي")}
        subtitle={t("اطلب أي تعديل على المنصة بكلامك، والمسؤول يعتمده.")}
        action={
          <Link href="/app/tickets/new" className={btn.primary}>
            <Plus aria-hidden className="size-4" />
            {t("طلب جديد")}
          </Link>
        }
      />
      {admin && (
        <div className="mb-6 flex flex-wrap items-center justify-end gap-3">
          <ScopeSwitch mine t={t} />
        </div>
      )}
      <TicketsTable
        tickets={tickets}
        t={t}
        locale={locale}
        reasons
        empty={
          <span className="inline-flex flex-wrap items-center justify-center gap-2">
            {t("ما عندك طلبات للحين")}
            <Link href="/app/tickets/new" className={cx(btn.ghost, btn.sm)}>
              {t("اكتب أول طلب")}
            </Link>
          </span>
        }
      />
    </div>
  );
}
