import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Check } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { Badge, Card, PageHeader, Stat, formatDateTime, type Tone } from "@/components/ui";
import { audienceSummary, getCampaign, previewHtml, recipientsOf } from "@/features/campaigns/service";
import { CAMPAIGN_STATUS, RECIPIENT_STATUS, SEGMENT_TYPES, statsOf, type CampaignStatus, type RecipientStatus } from "@/features/campaigns/model";
import { getI18n } from "@/lib/i18n/server";
import { Trail } from "../../events/Trail";
import { CampaignControls } from "./CampaignControls";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("الحملة") };
}
export const dynamic = "force-dynamic";

const STATUS_TONE: Record<CampaignStatus, Tone> = { draft: "neutral", scheduled: "info", sending: "warning", sent: "success", cancelled: "danger" };
const RECIPIENT_TONE: Record<RecipientStatus, Tone> = { queued: "neutral", sent: "success", demo: "info", failed: "danger", deferred: "warning" };

export default async function CampaignPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const staff = await requireAdmin(`/app/campaigns/${id}`);
  const c = await getCampaign(id);
  if (!c) notFound();
  const editable = c.status === "draft" || c.status === "scheduled";
  const [audience, html, recipients] = await Promise.all([editable ? audienceSummary(c.segment) : Promise.resolve(null), previewHtml(c), recipientsOf(id)]);
  const stats = statsOf(recipients);
  const { t, locale } = await getI18n();
  const reached = stats.sent + stats.demo;

  return (
    <>
      <PageHeader
        crumbs={<Trail label={t("مسار التنقل")} items={[{ href: "/app/campaigns", label: t("الحملات والإشعارات") }]} current={c.subject} />}
        title={c.subject}
        subtitle={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Badge tone={STATUS_TONE[c.status]}>{t(CAMPAIGN_STATUS[c.status])}</Badge>
            <span>{t("الشريحة: {name}", { name: t(SEGMENT_TYPES[c.segment.type]) })}</span>
            {c.scheduled_at && c.status === "scheduled" && <span className="text-fg-3">{t("مجدولة: {date}", { date: formatDateTime(c.scheduled_at, locale) })}</span>}
            {c.sent_at && <span className="text-fg-3">{t("أُرسلت: {date}", { date: formatDateTime(c.sent_at, locale) })}</span>}
          </span>
        }
      />

      <div className="flex flex-col gap-6">
        {recipients.length > 0 && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Stat label={t("المستلمون")} value={<span className="num">{stats.recipients}</span>} note={`${t("تجريبي (لم يُرسل)")}: ${stats.demo}`} />
            <Stat label={t("أُرسل")} value={<span className="num">{stats.sent}</span>} note={`${t("مؤجّل / فشل")}: ${stats.deferred} / ${stats.failed}`} />
            <Stat label={t("تفاعلوا (ضغطوا)")} value={<span className="num">{stats.clicked}</span>} note={reached ? t("{n}٪", { n: Math.round((stats.clicked / reached) * 100) }) : undefined} />
          </div>
        )}

        <div className="grid items-start gap-6 lg:grid-cols-2">
          <Card title={t("الإرسال")}>
            <CampaignControls
              id={c.id}
              status={c.status}
              audience={audience}
              myEmail={staff.email}
              canFollowUp={c.status === "sent" && stats.sent + stats.demo - stats.clicked > 0}
              nonActors={stats.sent + stats.demo - stats.clicked}
            />
          </Card>
          <Card title={t("معاينة الإيميل")}>
            <iframe title={t("معاينة")} srcDoc={html} sandbox="" className="h-[28rem] w-full rounded-lg border border-line bg-surface" />
          </Card>
        </div>

        {recipients.length > 0 && (
          <section aria-labelledby="recipients-title">
            <h2 id="recipients-title" className="mb-3 text-lg font-semibold leading-7">{t("سجل المستلمين ({n})", { n: recipients.length })}</h2>
            <div className="card ds-table-wrap max-h-[560px] overflow-y-auto">
              <table className="ds-table min-w-[640px]">
                <thead className="sticky top-0 z-[1]">
                  <tr>
                    <th scope="col" className="w-[30%]">{t("الاسم")}</th>
                    <th scope="col" className="w-[36%]">{t("البريد الإلكتروني")}</th>
                    <th scope="col" className="w-[22%]">{t("الحالة")}</th>
                    <th scope="col" className="w-[12%]">{t("تفاعل")}</th>
                  </tr>
                </thead>
                <tbody>
                  {recipients.slice(0, 300).map((r) => (
                    <tr key={r.email}>
                      <th scope="row" className="font-normal"><span className="block truncate">{r.name ?? "—"}</span></th>
                      <td><span className="mono inline-block max-w-full truncate align-middle text-[13px]" dir="ltr">{r.email}</span></td>
                      <td><Badge tone={RECIPIENT_TONE[r.status]}>{t(RECIPIENT_STATUS[r.status])}</Badge></td>
                      <td>
                        {r.clicked_at ? (
                          <span className="inline-flex items-center gap-1 text-success-fg"><Check aria-hidden className="size-4" strokeWidth={2} />{t("تفاعل")}</span>
                        ) : (
                          <span className="text-fg-3">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </>
  );
}
