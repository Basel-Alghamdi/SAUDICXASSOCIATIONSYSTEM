import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { createUserClient } from "@/lib/supabase/server";
import { EmptyState, PageHeader, btn } from "@/components/ui";
import { TicketCard, type TicketCardData } from "@/features/tickets/TicketCard";
import { getI18n } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("طلباتي") };
}

export default async function MyTicketsPage() {
  const staff = await requireStaff("/app/tickets/mine");
  const { t } = await getI18n();
  const supabase = await createUserClient();
  const { data } = await supabase
    .from("tickets")
    .select("id, number, title, status, created_at, rejected_reason, closed_reason")
    .eq("requester_id", staff.userId)
    .order("created_at", { ascending: false })
    .limit(100);
  const tickets = (data ?? []) as TicketCardData[];

  return (
    <div>
      <PageHeader title={t("طلباتي")} action={<Link href="/app/tickets/new" className={btn.primary}>+ {t("طلب جديد")}</Link>} />
      {tickets.length === 0 ? (
        <EmptyState title={t("ما عندك طلبات للحين")}>
          <Link href="/app/tickets/new" className={btn.primary}>{t("اكتب أول طلب")}</Link>
        </EmptyState>
      ) : (
        <div className="space-y-3">{tickets.map((t) => <TicketCard key={t.id} t={t} />)}</div>
      )}
    </div>
  );
}
