import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { BackLink, Card, Eyebrow, Stat, formatDateTime } from "@/components/ui";
import { audienceSummary, getCampaign, previewHtml, recipientsOf } from "@/features/campaigns/service";
import { CAMPAIGN_STATUS, RECIPIENT_STATUS, SEGMENT_TYPES, statsOf } from "@/features/campaigns/model";
import { CampaignControls } from "./CampaignControls";

export const metadata: Metadata = { title: "الحملة" };
export const dynamic = "force-dynamic";

export default async function CampaignPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const staff = await requireAdmin(`/app/campaigns/${id}`);
  const c = await getCampaign(id);
  if (!c) notFound();
  const editable = c.status === "draft" || c.status === "scheduled";
  const [audience, html, recipients] = await Promise.all([editable ? audienceSummary(c.segment) : Promise.resolve(null), previewHtml(c), recipientsOf(id)]);
  const stats = statsOf(recipients);

  return (
    <>
      <BackLink href="/app/campaigns">الحملات والإشعارات</BackLink>
      <Eyebrow>{CAMPAIGN_STATUS[c.status]} · {SEGMENT_TYPES[c.segment.type]}</Eyebrow>
      <h1 className="mb-1 text-2xl font-black">{c.subject}</h1>
      {c.scheduled_at && c.status === "scheduled" && <p className="text-cream-200">مجدولة: {formatDateTime(c.scheduled_at)}</p>}
      {c.sent_at && <p className="text-mist">أُرسلت: {formatDateTime(c.sent_at)}</p>}

      {recipients.length > 0 && (
        <div className="my-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
          <Stat label="المستلمون" value={stats.recipients} />
          <Stat label="أُرسل" value={stats.sent} tone="mint" />
          <Stat label="تجريبي (لم يُرسل)" value={stats.demo} tone="violet" />
          <Stat label="مؤجّل / فشل" value={`${stats.deferred} / ${stats.failed}`} tone="cream" />
          <Stat label="تفاعلوا (ضغطوا)" value={stats.clicked} note={stats.sent + stats.demo ? `${Math.round((stats.clicked / (stats.sent + stats.demo)) * 100)}٪` : undefined} />
        </div>
      )}

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="mb-3 font-black">الإرسال</h2>
          <CampaignControls
            id={c.id}
            status={c.status}
            audience={audience}
            myEmail={staff.email}
            canFollowUp={c.status === "sent" && stats.sent + stats.demo - stats.clicked > 0}
            nonActors={stats.sent + stats.demo - stats.clicked}
          />
        </Card>
        <Card>
          <h2 className="mb-3 font-black">معاينة الإيميل</h2>
          <iframe title="معاينة" srcDoc={html} sandbox="" className="h-[28rem] w-full rounded-2xl bg-white" />
        </Card>
      </div>

      {recipients.length > 0 && (
        <Card className="mt-4">
          <details>
            <summary className="cursor-pointer font-black">سجل المستلمين ({recipients.length})</summary>
            <ul className="mt-3 divide-y divide-night-700 text-sm">
              {recipients.slice(0, 300).map((r) => (
                <li key={r.email} className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0">
                    <span className="block truncate">{r.name ?? "—"}</span>
                    <span className="ltr block truncate text-start text-mist">{r.email}</span>
                  </span>
                  <span className="shrink-0 text-end">
                    <span className={r.status === "demo" ? "text-violet-300" : r.status === "sent" ? "text-mint-300" : r.status === "failed" ? "text-coral-400" : "text-cream-200"}>{RECIPIENT_STATUS[r.status]}</span>
                    {r.clicked_at && <span className="block text-xs text-cyan-300">✓ تفاعل</span>}
                  </span>
                </li>
              ))}
            </ul>
          </details>
        </Card>
      )}
    </>
  );
}
