import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { createUserClient } from "@/lib/supabase/server";
import { EmptyState, PageHeader, btn } from "@/components/ui";
import { TicketCard, type TicketCardData } from "@/features/tickets/TicketCard";

export const metadata: Metadata = { title: "طلباتي" };

export default async function MyTicketsPage() {
  const staff = await requireStaff("/app/tickets/mine");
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
      <PageHeader title="طلباتي" action={<Link href="/app/tickets/new" className={btn.primary}>+ طلب جديد</Link>} />
      {tickets.length === 0 ? (
        <EmptyState title="ما عندك طلبات للحين">
          <Link href="/app/tickets/new" className={btn.primary}>اكتب أول طلب</Link>
        </EmptyState>
      ) : (
        <div className="space-y-3">{tickets.map((t) => <TicketCard key={t.id} t={t} />)}</div>
      )}
    </div>
  );
}
