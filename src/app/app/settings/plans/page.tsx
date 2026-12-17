import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { adminDb } from "@/lib/supabase/admin";
import { PageHeader } from "@/components/ui";
import { PlanEditor, type PlanRow } from "./PlanEditor";

export const metadata: Metadata = { title: "العضويات والخطط" };

export default async function PlansPage() {
  await requireAdmin("/app/settings/plans");
  const { data } = await adminDb().from("membership_plans").select("*").order("sort");
  const plans = (data ?? []).map((p) => ({ ...p, price_sar: p.price_sar === null ? null : Number(p.price_sar) })) as PlanRow[];
  return (
    <div>
      <PageHeader title="العضويات والخطط" subtitle="أي تعديل هنا يُسجَّل في سجل الإجراءات." />
      <div className="space-y-4">{plans.map((p) => <PlanEditor key={p.id} plan={p} />)}</div>
    </div>
  );
}
