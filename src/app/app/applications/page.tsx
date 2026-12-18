import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { redirect } from "next/navigation";
import { adminDb } from "@/lib/supabase/admin";
import { ExternalLink, Inbox } from "lucide-react";
import { Badge, PageHeader, TabLinks, btn, formatDate, type Tone } from "@/components/ui";
import { APPLICATION_STATUS } from "@/features/membership/journey";
import { DemoBadge } from "@/features/members/ui";
import { getI18n } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("طلبات العضوية") };
}

// Design v2 status tones (soft tint + dot + word).
const TONE: Record<(typeof APPLICATION_STATUS)[string]["tone"], Tone> = { amber: "warning", blue: "info", green: "success", slate: "neutral", violet: "brand" };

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
      <PageHeader
        title={t("طلبات العضوية")}
        subtitle={t("راجع الطلبات الجديدة وتابع الدفع والتفعيل.")}
        action={
          <Link href="/join" target="_blank" className={btn.secondary}>
            {t("صفحة التقديم العامة")}
            <ExternalLink aria-hidden className="size-4 [&:dir(rtl)]:-scale-x-100" strokeWidth={1.75} />
          </Link>
        }
      />
      <div className="mb-5">
        <TabLinks
          label={t("حالة الطلب")}
          items={TABS.map((x, i) => ({ href: `/app/applications?tab=${x.key}`, label: t(x.label), count: counts[i], active: x.key === tab.key }))}
        />
      </div>
      <div className="card flex min-h-[392px] flex-col overflow-hidden">
        {rows.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-10 text-center">
            <span className="flex size-10 items-center justify-center rounded-lg bg-hover text-fg-2">
              <Inbox aria-hidden className="size-5" strokeWidth={1.75} />
            </span>
            <p className="font-semibold">{t("لا توجد طلبات هنا")}</p>
          </div>
        ) : (
          <div className="ds-table-wrap flex-1 rounded-none">
            <table className="ds-table min-w-[720px] table-fixed">
              <thead>
                <tr>
                  <th scope="col" className="w-[32%]">{t("مقدّم الطلب")}</th>
                  <th scope="col" className="w-[15%]">{t("النوع")}</th>
                  <th scope="col" className="w-[17%]">{t("العضوية")}</th>
                  <th scope="col" className="w-[14%]">{t("التاريخ")}</th>
                  <th scope="col" className="w-[22%]">{t("الحالة")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const status = APPLICATION_STATUS[r.status];
                  return (
                    // The whole row opens the application (the name link stretches over it).
                    <tr key={r.id} className="relative">
                      <th scope="row" className="font-normal">
                        <div className="flex min-w-0 items-center gap-2">
                          <Link href={`/app/applications/${r.id}`} className="truncate font-medium text-fg after:absolute after:inset-0 hover:underline">
                            {r.applicant_name}
                          </Link>
                          {r.is_demo && <DemoBadge />}
                        </div>
                      </th>
                      <td className="truncate">{r.kind === "renewal" ? t("تجديد") : t("عضوية جديدة")}</td>
                      <td className="truncate">{locale === "en" ? (r.membership_plans?.name_en ?? r.membership_plans?.name_ar) : r.membership_plans?.name_ar}</td>
                      <td className="num">{formatDate(r.created_at, locale)}</td>
                      <td>
                        <Badge tone={status ? TONE[status.tone] : "neutral"}>{status ? t(status.label) : r.status}</Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
