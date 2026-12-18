import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { redirect } from "next/navigation";
import { adminDb } from "@/lib/supabase/admin";
import { EmptyState, PageHeader, cx, formatDate } from "@/components/ui";
import { APPLICATION_STATUS } from "@/features/membership/journey";
import { DemoBadge } from "@/features/members/ui";
import { getI18n } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("طلبات العضوية") };
}

const TABS = [
  { key: "review", label: "بانتظار المراجعة", statuses: ["submitted", "under_review", "awaiting_board"] },
  { key: "payment", label: "بانتظار الدفع", statuses: ["awaiting_payment"] },
  { key: "done", label: "مكتملة", statuses: ["completed"] },
  { key: "rejected", label: "معتذر عنها", statuses: ["rejected", "cancelled"] },
];

export default async function ApplicationsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const staff = await requireStaff("/app/applications");
  if (!["admin", "board", "finance"].includes(staff.role)) redirect("/app");
  const { t, locale } = await getI18n();
  const { tab: raw } = await searchParams;
  const tab = TABS.find((x) => x.key === raw) ?? TABS[0];
  const db = adminDb();
  const counts = await Promise.all(
    TABS.map(async (x) => (await db.from("applications").select("id", { count: "exact", head: true }).in("status", x.statuses)).count ?? 0),
  );
  const { data } = await db
    .from("applications")
    .select("id, kind, status, applicant_name, created_at, is_demo, membership_plans(name_ar, name_en)")
    .in("status", tab.statuses)
    .order("created_at", { ascending: tab.key === "review" })
    .limit(100);
  const rows = (data ?? []) as unknown as { id: string; kind: string; status: string; applicant_name: string; created_at: string; is_demo: boolean; membership_plans: { name_ar: string; name_en: string } | null }[];

  return (
    <div>
      <PageHeader title={t("طلبات العضوية")} subtitle={t("راجع الطلبات الجديدة وتابع الدفع والتفعيل.")} />
      <Link href="/join" target="_blank" className="mb-4 inline-block text-sm text-cyan-300 underline">{t("صفحة التقديم العامة ↗")}</Link>
      <div role="tablist" className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {TABS.map((x, i) => (
          <Link key={x.key} role="tab" aria-selected={x.key === tab.key} href={`/app/applications?tab=${x.key}`}
            className={cx("flex min-h-11 shrink-0 items-center gap-2 rounded-full px-4 font-medium", x.key === tab.key ? "bg-brand-50 text-brand-300 ring-1 ring-inset ring-brand-200" : "bg-white text-slate-700 ring-1 ring-slate-200")}>
            {t(x.label)}
            <span className={cx("rounded-full px-2 text-sm", x.key === tab.key ? "bg-brand-100" : "bg-slate-100")}>{counts[i]}</span>
          </Link>
        ))}
      </div>
      {rows.length === 0 ? (
        <EmptyState title={t("لا توجد طلبات هنا")} />
      ) : (
        <ul className="grid grid-cols-1 gap-2 md:grid-cols-2 2xl:grid-cols-3">
          {rows.map((r) => (
            <li key={r.id}>
              <Link href={`/app/applications/${r.id}`} className="block rounded-2xl border border-slate-200 bg-white p-4 shadow-sm hover:border-brand-500">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-lg font-semibold">{r.applicant_name}</p>
                    <p className="text-sm text-slate-500">
                      {r.kind === "renewal" ? t("تجديد") : t("عضوية جديدة")} · {locale === "en" ? (r.membership_plans?.name_en ?? r.membership_plans?.name_ar) : r.membership_plans?.name_ar} · {formatDate(r.created_at, locale)}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-sm font-semibold">{APPLICATION_STATUS[r.status] ? t(APPLICATION_STATUS[r.status].label) : r.status}</span>
                </div>
                {r.is_demo && <p className="mt-2"><DemoBadge /></p>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
