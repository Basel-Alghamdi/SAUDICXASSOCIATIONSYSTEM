import type { Metadata } from "next";
import Link from "next/link";
import { Clock, Search, ShieldCheck, TriangleAlert, type LucideIcon } from "lucide-react";
import { requireMembersAccess } from "@/lib/auth";
import { PageHeader, cx } from "@/components/ui";
import { computeRisks, nextMatchingEvent } from "@/features/monitoring/service";
import { LEVELS, type Level } from "@/features/monitoring/risk";
import { Recompute } from "./MemberRow";
import { HowWeScore } from "./HowWeScore";
import { RiskBoard } from "./RiskBoard";
import { RISK_TITLE } from "./levels";
import { getI18n } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("مراقبة الأعضاء") };
}
export const dynamic = "force-dynamic";

// Each risk segment's icon tile: a soft status tint with its icon.
const SEGMENTS: Record<Level, { icon: LucideIcon; tile: string }> = {
  high: { icon: TriangleAlert, tile: "bg-danger-bg text-danger-fg" },
  medium: { icon: Clock, tile: "bg-warning-bg text-warning-fg" },
  low: { icon: ShieldCheck, tile: "bg-success-bg text-success-fg" },
};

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
  const rules: Record<Level, string> = { high: t("70٪+ · تنبيه فوري"), medium: t("40–69٪ · متابعة أسبوعية"), low: t("أقل من 40٪ · بدون إجراء") };

  return (
    <>
      <PageHeader
        title={t("مراقبة الأعضاء")}
        subtitle={t("محرك التنبؤ: احتمال مغادرة كل عضو، ليش، ووش الخطوة المقترحة.")}
        action={
          <>
            <HowWeScore />
            <Recompute />
          </>
        }
      />

      {/* The three segments are the level filter; the selected one gets a 1px inset ring, so its size never changes. */}
      <nav aria-label={t("المستوى")} className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        {(["high", "medium", "low"] as Level[]).map((l) => {
          const { icon: Icon, tile } = SEGMENTS[l];
          const on = l === level;
          return (
            <Link
              key={l}
              href={`/app/monitoring?level=${l}`}
              aria-current={on ? "page" : undefined}
              scroll={false}
              className={cx("card flex flex-col gap-3 p-4 hover:bg-subtle sm:p-5 xl:flex-row xl:items-center xl:gap-4", on && "border-action ring-1 ring-inset ring-action")}
            >
              <span className={cx("grid size-10 shrink-0 place-items-center rounded-lg xl:size-12", tile)}>
                <Icon aria-hidden className="size-5" strokeWidth={1.75} />
              </span>
              <span className="min-w-0">
                <span className="stat__label block">{t(LEVELS[l].label)}</span>
                <span className="stat__value block">{counts[l]}</span>
                <span className="stat__context block">{rules[l]}</span>
              </span>
            </Link>
          );
        })}
      </nav>

      <RiskBoard
        key={`${level}|${q}`}
        title={t(RISK_TITLE[level])}
        more={list.length > 100}
        search={
          <form role="search" className="w-full sm:w-[280px]">
            <input type="hidden" name="level" value={level} />
            <label className="relative block">
              <span className="sr-only">{t("ابحث بالاسم أو الإيميل أو رقم العضوية")}</span>
              <Search aria-hidden className="pointer-events-none absolute start-3 top-3 size-4 text-fg-3" strokeWidth={1.75} />
              <input type="search" name="q" defaultValue={q} placeholder={t("ابحث بالاسم أو الإيميل أو رقم العضوية")} className="input ps-9" autoComplete="off" />
            </label>
          </form>
        }
        rows={list.slice(0, 100).map((r) => ({
          membershipId: r.membershipId,
          name: r.name,
          plan: r.plan,
          number: r.membershipNumber,
          score: r.score,
          level: r.level,
          step: r.step,
          isDemo: r.isDemo,
          factors: r.factors,
          days: r.daysToExpiry,
          nextEvent: (r.daysToExpiry !== null && r.daysToExpiry >= 0 ? nextMembers : nextPublic)?.title ?? null,
        }))}
      />
    </>
  );
}
