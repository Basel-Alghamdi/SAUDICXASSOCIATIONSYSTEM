import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { adminDb } from "@/lib/supabase/admin";
import { EmptyState, PageHeader, cx } from "@/components/ui";
import { statusesForLabel, type UserLabelKey } from "@/features/tickets/labels";
import { TicketCard, type TicketCardData } from "@/features/tickets/TicketCard";
import { getI18n } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("طلبات التطوير") };
}

const TABS: { key: UserLabelKey; label: string; labels: UserLabelKey[] }[] = [
  { key: "pending", label: "بانتظار الاعتماد", labels: ["pending", "clarify"] },
  { key: "in_progress", label: "جاري التنفيذ", labels: ["in_progress"] },
  { key: "done", label: "منجزة", labels: ["done"] },
  { key: "rejected", label: "مرفوضة", labels: ["rejected"] },
];

export default async function AdminTicketsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await requireAdmin("/app/tickets");
  const { t } = await getI18n();
  const { tab: rawTab } = await searchParams;
  const tab = TABS.find((t) => t.key === rawTab) ?? TABS[0];
  const db = adminDb();

  const counts = await Promise.all(
    TABS.map(async (t) => {
      const { count } = await db
        .from("tickets")
        .select("id", { count: "exact", head: true })
        .in("status", t.labels.flatMap(statusesForLabel));
      return count ?? 0;
    }),
  );

  const { data } = await db
    .from("tickets")
    .select("id, number, title, status, created_at, rejected_reason, closed_reason, requester_id")
    .in("status", tab.labels.flatMap(statusesForLabel))
    .order("created_at", { ascending: tab.key === "pending" })
    .limit(100);
  const ids = [...new Set((data ?? []).map((t) => t.requester_id))];
  const { data: people } = ids.length
    ? await db.from("staff_profiles").select("user_id, full_name").in("user_id", ids)
    : { data: [] };
  const names = new Map((people ?? []).map((p) => [p.user_id, p.full_name]));
  const tickets: TicketCardData[] = (data ?? []).map((t) => ({ ...t, requester_name: names.get(t.requester_id) }));

  return (
    <div>
      <PageHeader title={t("طلبات التطوير")} subtitle={t("اعتمد أو ارفض طلبات التعديل على المنصة.")} />
      <div role="tablist" className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {TABS.map((tb, i) => (
          <Link
            key={tb.key}
            role="tab"
            aria-selected={tb.key === tab.key}
            href={`/app/tickets?tab=${tb.key}`}
            className={cx(
              "flex min-h-11 shrink-0 items-center gap-2 rounded-full px-4 font-medium",
              tb.key === tab.key ? "bg-brand-50 text-brand-300 ring-1 ring-inset ring-brand-200" : "bg-white text-slate-700 ring-1 ring-slate-200",
            )}
          >
            {t(tb.label)}
            <span className={cx("rounded-full px-2 text-sm", tb.key === tab.key ? "bg-brand-100" : "bg-slate-100")}>{counts[i]}</span>
          </Link>
        ))}
      </div>
      {tickets.length === 0 ? (
        <EmptyState title={t("لا توجد طلبات هنا")} />
      ) : (
        <div className="space-y-3">{tickets.map((t) => <TicketCard key={t.id} t={t} showFriendly={false} />)}</div>
      )}
    </div>
  );
}
