import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { adminDb } from "@/lib/supabase/admin";
import { BackLink, Card, PageHeader } from "@/components/ui";
import { ComposeForm } from "./ComposeForm";

export const metadata: Metadata = { title: "حملة جديدة" };
export const dynamic = "force-dynamic";

export default async function NewCampaignPage({ searchParams }: { searchParams: Promise<{ segment?: string; event?: string }> }) {
  await requireAdmin("/app/campaigns/new");
  const sp = await searchParams;
  const db = adminDb();
  const [{ data: events }, { data: plans }] = await Promise.all([
    db.from("events").select("id, title, starts_at").lte("starts_at", new Date().toISOString()).order("starts_at", { ascending: false }).limit(50),
    db.from("membership_plans").select("code, name_ar").eq("active", true).order("sort"),
  ]);
  return (
    <>
      <BackLink href="/app/campaigns">الحملات والإشعارات</BackLink>
      <PageHeader title="حملة بريدية جديدة" subtitle="اكتب بالعربي، اختر الشريحة، وراجع قبل الإرسال." />
      <Card>
        <ComposeForm
          events={(events ?? []).map((e) => ({ id: e.id as string, title: e.title as string }))}
          plans={(plans ?? []).map((p) => ({ code: p.code as string, name: p.name_ar as string }))}
          defaults={sp.segment === "event_attendees" && sp.event ? { segment: "event_attendees", event_id: sp.event } : undefined}
        />
      </Card>
    </>
  );
}
