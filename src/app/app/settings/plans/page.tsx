import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { adminDb } from "@/lib/supabase/admin";
import { PageHeader } from "@/components/ui";
import { getI18n } from "@/lib/i18n/server";
import { PlanEditor, type PlanRow } from "./PlanEditor";
import { NewPlanForm } from "./NewPlanForm";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("العضويات والخطط") };
}

export default async function PlansPage() {
  await requireAdmin("/app/settings/plans");
  const { t } = await getI18n();
  const { data } = await adminDb().from("membership_plans").select("*").order("sort");
  const plans = (data ?? []).map((p) => ({ ...p, price_sar: p.price_sar === null ? null : Number(p.price_sar) })) as PlanRow[];
  const nextSort = Math.max(0, ...(data ?? []).map((p) => Number(p.sort) || 0)) + 1;
  return (
    <div>
      <PageHeader title={t("العضويات والخطط")} subtitle={t("أي تعديل هنا يُسجَّل في سجل الإجراءات.")} />
      <div className="flex flex-col gap-4">
        {plans.map((p) => <PlanEditor key={p.id} plan={p} />)}
        <NewPlanForm nextSort={nextSort} />
      </div>
    </div>
  );
}
