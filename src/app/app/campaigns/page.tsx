import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { Card, EmptyState, PageHeader, btn, formatDateTime } from "@/components/ui";
import { listAnnouncements, listCampaigns } from "@/features/campaigns/service";
import { CAMPAIGN_STATUS, SEGMENT_TYPES } from "@/features/campaigns/model";
import { env } from "@/lib/env";
import { getI18n } from "@/lib/i18n/server";
import { AnnouncementForm, AnnouncementToggle } from "./Announcements";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("الحملات والإشعارات") };
}
export const dynamic = "force-dynamic";

export default async function CampaignsPage() {
  await requireAdmin("/app/campaigns");
  const [campaigns, announcements] = await Promise.all([listCampaigns(), listAnnouncements()]);
  const { t, locale } = await getI18n();
  return (
    <>
      <PageHeader
        title={t("الحملات والإشعارات")}
        subtitle={t("حملات بريدية لشرائح الأعضاء، وإعلانات داخل المنصة. حد الإرسال اليومي: {n} إيميل.", { n: env.brevoDailyLimit() })}
        action={<Link href="/app/campaigns/new" className={btn.primary}>{t("+ حملة جديدة")}</Link>}
      />
      <h2 className="mb-2 font-black">{t("الحملات البريدية")}</h2>
      {campaigns.length === 0 ? (
        <EmptyState title={t("ما فيه حملات للحين.")}><Link href="/app/campaigns/new" className="text-cyan-300 underline">{t("اكتب أول حملة")}</Link></EmptyState>
      ) : (
        <ul className="space-y-3">
          {campaigns.map((c) => (
            <li key={c.id}>
              <Link href={`/app/campaigns/${c.id}`} className="block rounded-3xl border border-night-700 bg-night-900/90 p-4 transition hover:border-cyan-300">
                <p className="text-sm text-violet-300">{t(CAMPAIGN_STATUS[c.status])} · {t(SEGMENT_TYPES[c.segment.type])}</p>
                <p className="mt-1 font-black">{c.subject}</p>
                <p className="text-sm text-mist">
                  {formatDateTime(c.sent_at ?? c.scheduled_at ?? c.created_at, locale)}
                  {c.stats?.recipients
                    ? ` · ${t("{recipients} مستلم · {sent} أُرسل · {demo} تجريبي · {clicked} تفاعل", { recipients: c.stats.recipients, sent: c.stats.sent ?? 0, demo: c.stats.demo ?? 0, clicked: c.stats.clicked ?? 0 })}`
                    : ""}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <h2 className="mb-2 mt-8 font-black">{t("إعلانات داخل المنصة")}</h2>
      <Card>
        <p className="mb-3 text-sm text-mist">{t("يظهر الإعلان شريطاً أعلى الصفحات لكل مستخدمي المنصة.")}</p>
        <AnnouncementForm />
        <ul className="mt-4 divide-y divide-night-700">
          {announcements.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-3 py-2">
              <span className={a.active ? "" : "text-slate-500 line-through"}>{a.text}</span>
              <AnnouncementToggle id={a.id} active={a.active} />
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
