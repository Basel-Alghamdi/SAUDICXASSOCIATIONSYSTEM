import type { Metadata } from "next";
import Link from "next/link";
import { Mail, Plus } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { Badge, EmptyState, PageHeader, btn, cx, formatDate, type Tone } from "@/components/ui";
import { listAnnouncements, listCampaigns } from "@/features/campaigns/service";
import { CAMPAIGN_STATUS, SEGMENT_TYPES, type CampaignStatus } from "@/features/campaigns/model";
import { env } from "@/lib/env";
import { intlLocale } from "@/lib/i18n";
import { getI18n } from "@/lib/i18n/server";
import { AnnouncementForm, AnnouncementToggle } from "./Announcements";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("الحملات والإشعارات") };
}
export const dynamic = "force-dynamic";

const STATUS_TONE: Record<CampaignStatus, Tone> = { draft: "neutral", scheduled: "info", sending: "warning", sent: "success", cancelled: "danger" };
const ANNOUNCEMENT_TONE = { info: "معلومة", success: "خبر سار", warning: "تنبيه" } as const;
/** An active announcement past its end date no longer shows (same rule as activeAnnouncements). */
const hasEnded = (endsAt: string | null) => !!endsAt && Date.parse(endsAt) <= Date.now();

export default async function CampaignsPage() {
  await requireAdmin("/app/campaigns");
  const [campaigns, announcements] = await Promise.all([listCampaigns(), listAnnouncements()]);
  const { t, locale } = await getI18n();
  const day = new Intl.DateTimeFormat(intlLocale(locale), { timeZone: "Asia/Riyadh", day: "numeric", month: "long" });
  const time = new Intl.DateTimeFormat(intlLocale(locale), { timeZone: "Asia/Riyadh", hour: "numeric", minute: "2-digit" });

  return (
    <>
      <PageHeader
        title={t("الحملات والإشعارات")}
        subtitle={t("حملات بريدية لشرائح الأعضاء، وإعلانات داخل المنصة. حد الإرسال اليومي: {n} إيميل.", { n: env.brevoDailyLimit() })}
        action={
          <Link href="/app/campaigns/new" className={btn.primary}>
            <Plus aria-hidden className="size-4" strokeWidth={2} />
            {t("حملة جديدة")}
          </Link>
        }
      />

      <div className="flex flex-col gap-10">
        <section aria-labelledby="campaigns-title">
          <h2 id="campaigns-title" className="mb-3 text-lg font-semibold leading-7">{t("الحملات البريدية")}</h2>
          {campaigns.length === 0 ? (
            <EmptyState title={t("ما فيه حملات للحين.")} icon={<Mail aria-hidden className="size-5" strokeWidth={1.75} />}>
              <Link href="/app/campaigns/new" className="font-medium text-fg-brand hover:underline">{t("اكتب أول حملة")}</Link>
            </EmptyState>
          ) : (
            <div className="card ds-table-wrap">
              <table className="ds-table min-w-[760px] [&_tbody_td]:h-[68px] [&_tbody_th]:h-[68px]">
                <thead>
                  <tr>
                    <th scope="col" className="w-[38%]">{t("الحملة")}</th>
                    <th scope="col" className="w-[16%]">{t("التاريخ")}</th>
                    <th scope="col" className="w-[14%]">{t("المستلمون")}</th>
                    <th scope="col" className="w-[10%]">{t("وصل")}</th>
                    <th scope="col" className="w-[10%]">{t("تفاعل")}</th>
                    <th scope="col" className="w-[12%]">{t("الحالة")}</th>
                  </tr>
                </thead>
                <tbody>
                  {campaigns.map((c) => {
                    const when = new Date(c.sent_at ?? c.scheduled_at ?? c.created_at);
                    const s = c.stats ?? {};
                    const recipients = s.recipients ?? 0;
                    const demo = s.demo ?? 0;
                    return (
                      <tr key={c.id}>
                        <th scope="row" className="font-normal">
                          <span className="flex min-w-0 flex-col">
                            <Link href={`/app/campaigns/${c.id}`} className="truncate font-medium text-fg hover:text-fg-brand hover:underline">{c.subject}</Link>
                            <span className="truncate text-[13px] leading-5 text-fg-3">{t("الشريحة: {name}", { name: t(SEGMENT_TYPES[c.segment.type]) })}</span>
                          </span>
                        </th>
                        <td>
                          <span className="flex flex-col text-[13px] leading-5">
                            <span>{day.format(when)}</span>
                            <span className="num text-fg-3">{time.format(when)}</span>
                          </span>
                        </td>
                        <td>
                          {recipients ? (
                            <span className="flex flex-col">
                              <span className="num">{recipients}</span>
                              {demo > 0 && <span className="text-xs leading-4 text-fg-3">{demo >= recipients ? t("كلها تجريبية") : t("منها {n} تجريبية", { n: demo })}</span>}
                            </span>
                          ) : (
                            <span className="text-fg-3">—</span>
                          )}
                        </td>
                        <td className="num">{recipients ? (s.sent ?? 0) : <span className="text-fg-3">—</span>}</td>
                        <td className="num">{recipients ? (s.clicked ?? 0) : <span className="text-fg-3">—</span>}</td>
                        <td>
                          <Badge tone={STATUS_TONE[c.status]}>{t(CAMPAIGN_STATUS[c.status])}</Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section aria-labelledby="announce-title">
          <h2 id="announce-title" className="text-lg font-semibold leading-7">{t("إعلان داخل المنصة")}</h2>
          <p className="mb-3 text-sm text-fg-2">{t("يظهر الإعلان شريطاً أعلى الصفحات لكل مستخدمي المنصة.")}</p>
          <AnnouncementForm />

          {announcements.length > 0 && (
            <>
              <h3 className="mb-3 mt-8 text-base font-semibold">{t("الإعلانات المنشورة")}</h3>
              <div className="card ds-table-wrap">
                <table className="ds-table min-w-[720px]">
                  <thead>
                    <tr>
                      <th scope="col" className="w-[46%]">{t("نص الإعلان")}</th>
                      <th scope="col" className="w-[12%]">{t("النوع")}</th>
                      <th scope="col" className="w-[16%]">{t("ينتهي")}</th>
                      <th scope="col" className="w-[12%]">{t("الحالة")}</th>
                      <th scope="col" className="w-[14%]"><span className="sr-only">{t("إجراء")}</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {announcements.map((a) => {
                      const ended = hasEnded(a.ends_at);
                      return (
                        <tr key={a.id}>
                          <th scope="row" className="font-normal">
                            <span className="flex min-w-0 flex-col">
                              <span className={cx("truncate", !a.active && "text-fg-3")}>{a.text}</span>
                              {a.link_url && <span className="mono max-w-full self-start truncate text-xs leading-4 text-fg-3" dir="ltr">{a.link_url}</span>}
                            </span>
                          </th>
                          <td><Badge tag>{t(ANNOUNCEMENT_TONE[a.tone])}</Badge></td>
                          <td className="text-[13px] text-fg-2">{a.ends_at ? formatDate(a.ends_at, locale) : t("بدون انتهاء")}</td>
                          <td>
                            {!a.active ? <Badge>{t("موقوف")}</Badge> : ended ? <Badge tone="warning">{t("انتهى")}</Badge> : <Badge tone="success">{t("فعّال")}</Badge>}
                          </td>
                          <td className="text-end">
                            <AnnouncementToggle id={a.id} active={a.active} text={a.text} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      </div>
    </>
  );
}
