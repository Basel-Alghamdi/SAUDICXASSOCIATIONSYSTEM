import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { adminDb } from "@/lib/supabase/admin";
import { PageHeader, TabLinks, btn } from "@/components/ui";
import { statusesForLabel, type UserLabelKey } from "@/features/tickets/labels";
import type { TicketCardData } from "@/features/tickets/TicketCard";
import { getI18n } from "@/lib/i18n/server";
import { ScopeSwitch, TicketsTable } from "./TicketsTable";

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
  const { t, locale } = await getI18n();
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
      <PageHeader
        title={t("طلبات التطوير")}
        subtitle={t("اطلب أي تعديل على المنصة بكلامك، والمسؤول يعتمده.")}
        action={
          <Link href="/app/tickets/new" className={btn.primary}>
            <Plus aria-hidden className="size-4" />
            {t("طلب جديد")}
          </Link>
        }
      />
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <TabLinks
          label={t("حالة الطلب")}
          items={TABS.map((tb, i) => ({ href: `/app/tickets?tab=${tb.key}`, label: t(tb.label), count: counts[i], active: tb.key === tab.key }))}
        />
        <ScopeSwitch mine={false} t={t} />
      </div>
      <TicketsTable tickets={tickets} t={t} locale={locale} requester empty={t("لا توجد طلبات هنا")} />
    </div>
  );
}
