import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { adminDb } from "@/lib/supabase/admin";
import { PageHeader } from "@/components/ui";
import { getI18n } from "@/lib/i18n/server";
import { Trail } from "../../events/Trail";
import { ComposeForm } from "./ComposeForm";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("حملة جديدة") };
}
export const dynamic = "force-dynamic";

export default async function NewCampaignPage({ searchParams }: { searchParams: Promise<{ segment?: string; event?: string }> }) {
  await requireAdmin("/app/campaigns/new");
  const sp = await searchParams;
  const { t, locale } = await getI18n();
  const db = adminDb();
  const [{ data: events }, { data: plans }] = await Promise.all([
    db.from("events").select("id, title, starts_at").lte("starts_at", new Date().toISOString()).order("starts_at", { ascending: false }).limit(50),
    db.from("membership_plans").select("code, name_ar, name_en").eq("active", true).order("sort"),
  ]);
  return (
    <>
      <PageHeader
        crumbs={<Trail label={t("مسار التنقل")} items={[{ href: "/app/campaigns", label: t("الحملات والإشعارات") }]} current={t("حملة جديدة")} />}
        title={t("حملة بريدية جديدة")}
        subtitle={t("اكتب بالعربي، اختر الشريحة، وراجع قبل الإرسال.")}
      />
      <ComposeForm
        events={(events ?? []).map((e) => ({ id: e.id as string, title: e.title as string }))}
        plans={(plans ?? []).map((p) => ({ code: p.code as string, name: ((locale === "en" && p.name_en) || p.name_ar) as string }))}
        defaults={sp.segment === "event_attendees" && sp.event ? { segment: "event_attendees", event_id: sp.event } : undefined}
      />
    </>
  );
}
