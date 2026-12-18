import type { Metadata } from "next";
import Link from "next/link";
import { requireMembersAccess } from "@/lib/auth";
import { PageHeader, Stat, cx } from "@/components/ui";
import { computeRisks, nextMatchingEvent } from "@/features/monitoring/service";
import { FACTOR_LABELS, LEVELS, WEIGHTS, type Level } from "@/features/monitoring/risk";
import { MemberRow, Recompute } from "./MemberRow";
import { getI18n } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("مراقبة الأعضاء") };
}
export const dynamic = "force-dynamic";

export default async function MonitoringPage({ searchParams }: { searchParams: Promise<{ level?: string; q?: string }> }) {
  await requireMembersAccess("/app/monitoring");
  const { t } = await getI18n();
  const sp = await searchParams;
  const level: Level = sp.level === "medium" || sp.level === "low" ? sp.level : "high";
  const q = (sp.q ?? "").trim();
  const [all, nextPublic, nextMembers] = await Promise.all([computeRisks(), nextMatchingEvent(false), nextMatchingEvent(true)]);
  const counts = { high: 0, medium: 0, low: 0 } as Record<Level, number>;
  for (const r of all) counts[r.level]++;
  const list = all
    .filter((r) => r.level === level && (!q || r.name.includes(q) || r.email.includes(q.toLowerCase()) || (r.membershipNumber ?? "").includes(q.toUpperCase())))
    .sort((a, b) => b.score - a.score);

  return (
    <>
      <PageHeader title={t("مراقبة الأعضاء")} subtitle={t("محرك التنبؤ: احتمال مغادرة كل عضو، ليش، ووش الخطوة المقترحة.")} action={<Recompute />} />

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Stat label={t("مرتفع")} value={counts.high} note={t("70٪+ · تنبيه فوري")} tone="coral" />
        <Stat label={t("متوسط")} value={counts.medium} note={t("40–69٪ · متابعة أسبوعية")} tone="cream" />
        <Stat label={t("منخفض")} value={counts.low} note={t("أقل من 40٪ · بدون إجراء")} tone="mint" />
      </div>

      <details className="mb-4 rounded-3xl border border-night-700 bg-night-900/90 p-4">
        <summary className="cursor-pointer font-black">{t("كيف نحسب الاحتمال؟")}</summary>
        <p className="mt-2 text-sm text-mist">{t("قواعد واضحة بأوزان ثابتة (المجموع 100). لا يوجد صندوق أسود: كل نقطة لها سبب مكتوب.")}</p>
        <ul className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
          {(Object.keys(WEIGHTS) as (keyof typeof WEIGHTS)[]).map((k) => (
            <li key={k} className="flex justify-between rounded-2xl bg-night-950 px-3 py-2">
              <span>{t(FACTOR_LABELS[k])}</span>
              <span className="font-latin font-black text-cyan-300">{WEIGHTS[k]}</span>
            </li>
          ))}
        </ul>
      </details>

      <nav className="mb-3 flex gap-2" aria-label={t("المستوى")}>
        {(["high", "medium", "low"] as Level[]).map((l) => (
          <Link key={l} href={`/app/monitoring?level=${l}`} aria-current={l === level ? "page" : undefined} className={cx("flex min-h-11 items-center gap-2 rounded-full px-4", l === level ? "bg-brand-50 text-brand-300 ring-1 ring-inset ring-brand-200" : "border border-night-700 text-mist")}>
            {t(LEVELS[l].label)} <span className="font-latin">{counts[l]}</span>
          </Link>
        ))}
      </nav>
      <form className="mb-4">
        <input type="hidden" name="level" value={level} />
        <input name="q" defaultValue={q} placeholder={t("ابحث بالاسم أو الإيميل أو رقم العضوية")} className="min-h-11 w-full rounded-2xl border border-night-700 bg-night-950 px-4" />
      </form>

      <ul className="grid grid-cols-1 items-start gap-3 xl:grid-cols-2">
        {list.length === 0 && <li className="rounded-3xl border border-dashed border-night-700 p-8 text-center text-mist">{t("ما فيه أعضاء هنا.")}</li>}
        {list.slice(0, 100).map((r) => (
          <MemberRow
            key={r.membershipId}
            r={{ membershipId: r.membershipId, name: r.name, plan: r.plan, number: r.membershipNumber, score: r.score, level: r.level, reasons: r.reasons, step: r.step, isDemo: r.isDemo, factors: r.factors }}
            nextEvent={(r.daysToExpiry !== null && r.daysToExpiry >= 0 ? nextMembers : nextPublic)?.title ?? null}
          />
        ))}
      </ul>
      {list.length > 100 && <p className="mt-3 text-center text-sm text-mist">{t("يظهر أعلى 100. استخدم البحث للباقي.")}</p>}
    </>
  );
}
