import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { EmptyState, PageHeader, Stat, btn, cx } from "@/components/ui";
import { listEvents } from "@/features/events/service";
import { EVENT_KINDS, EVENT_MODES, attendanceRate, formatEventDate, isPast } from "@/features/events/model";
import { DemoBadge } from "@/features/members/ui";
import { getI18n } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("البرامج والفعاليات") };
}
export const dynamic = "force-dynamic";

export default async function EventsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await requireStaff("/app/events");
  const { t, locale } = await getI18n();
  const { tab: rawTab } = await searchParams;
  const tab = rawTab === "past" ? "past" : "upcoming";
  const all = await listEvents();
  const now = new Date();
  const upcoming = all.filter((e) => !isPast(e, now)).reverse();
  const past = all.filter((e) => isPast(e, now));
  const list = tab === "past" ? past : upcoming;

  const pastAccepted = past.reduce((s, e) => s + e.stats.accepted, 0);
  const pastAttended = past.reduce((s, e) => s + e.stats.attended, 0);
  const pending = upcoming.reduce((s, e) => s + e.stats.pending, 0);

  return (
    <>
      <PageHeader
        title={t("البرامج والفعاليات")}
        subtitle={t("برامج، فعاليات، ورش عمل وجلسات حوارية: التسجيل والقبول والحضور والشهادات.")}
        action={<Link href="/app/events/new" className={btn.primary}>{t("+ فعالية جديدة")}</Link>}
      />
      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Stat label={t("قادمة")} value={upcoming.length} />
        <Stat label={t("بانتظار المراجعة")} value={pending} tone={pending ? "cream" : "cyan"} />
        <Stat label={t("نسبة الحضور (السابقة)")} value={t("{n}٪", { n: attendanceRate(pastAccepted, pastAttended) ?? 0 })} tone="mint" />
      </div>
      <nav className="mb-4 flex gap-2" aria-label={t("تصفية")}>
        {[
          ["upcoming", t("القادمة ({n})", { n: upcoming.length })],
          ["past", t("السابقة ({n})", { n: past.length })],
        ].map(([k, label]) => (
          <Link key={k} href={`/app/events?tab=${k}`} aria-current={tab === k ? "page" : undefined} className={cx("flex min-h-11 items-center rounded-full px-4 font-medium", tab === k ? "bg-brand-50 text-brand-300 ring-1 ring-inset ring-brand-200" : "border border-night-700 text-mist")}>
            {label}
          </Link>
        ))}
      </nav>
      {list.length === 0 ? (
        <EmptyState title={tab === "past" ? t("ما فيه فعاليات سابقة.") : t("ما فيه فعاليات قادمة.")}>
          <Link href="/app/events/new" className="text-cyan-300 underline">{t("أنشئ أول فعالية")}</Link>
        </EmptyState>
      ) : (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {list.map((e) => {
            const rate = attendanceRate(e.stats.accepted, e.stats.attended);
            return (
              <li key={e.id}>
                <Link href={`/app/events/${e.id}`} className="block rounded-3xl border border-night-700 bg-night-900/90 p-4 transition hover:border-cyan-300 sm:p-5">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="rounded-full bg-violet-100 px-2.5 py-0.5 font-semibold text-violet-300">{t(EVENT_KINDS[e.kind])}</span>
                    <span className="text-mist">{t(EVENT_MODES[e.mode])}</span>
                    {e.audience === "members" && <span className="text-cream-200">{t("للأعضاء")}</span>}
                    {!e.registration_open && tab === "upcoming" && <span className="text-coral-400">{t("التسجيل مغلق")}</span>}
                    {e.is_demo && <DemoBadge />}
                  </div>
                  <p className="mt-2 text-lg font-black">{e.title}</p>
                  <p className="text-sm text-mist">{formatEventDate(e.starts_at, locale)}</p>
                  <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
                    <span>{t("المقبولون:")} <b className="font-latin">{e.stats.accepted}</b>{e.capacity ? <span className="text-mist"> / {e.capacity}</span> : null}</span>
                    {e.stats.pending > 0 && <span className="text-cream-200">{t("بانتظار المراجعة:")} <b className="font-latin">{e.stats.pending}</b></span>}
                    {e.stats.waitlisted > 0 && <span className="text-cyan-300">{t("الانتظار:")} <b className="font-latin">{e.stats.waitlisted}</b></span>}
                    {tab === "past" && <span className="text-mint-300">{t("الحضور:")} <b className="font-latin">{e.stats.attended}</b> ({t("{n}٪", { n: rate ?? 0 })})</span>}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
