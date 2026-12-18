import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, Info, Plus } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { Badge, EmptyState, PageHeader, TabLinks, btn, cx } from "@/components/ui";
import { listEvents } from "@/features/events/service";
import { AUDIENCES, EVENT_KINDS, EVENT_MODES, attendanceRate, isPast } from "@/features/events/model";
import { getI18n } from "@/lib/i18n/server";
import { intlLocale, type Locale } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("البرامج والفعاليات") };
}
export const dynamic = "force-dynamic";

/** The date tile and the line beside it: day, short month, weekday and time (Riyadh). */
function when(iso: string, locale: Locale) {
  const d = new Date(iso);
  const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(intlLocale(locale), { timeZone: "Asia/Riyadh", ...o }).format(d);
  return { day: f({ day: "numeric" }), month: f({ month: "short" }), weekday: f({ weekday: "long" }), time: f({ hour: "numeric", minute: "2-digit" }) };
}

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

  const summary = [
    { label: t("قادمة"), value: upcoming.length },
    { label: t("طلبات تسجيل بانتظار المراجعة"), value: pending },
    { label: t("نسبة الحضور في السابقة"), value: t("{n}٪", { n: attendanceRate(pastAccepted, pastAttended) ?? 0 }) },
  ];

  return (
    <>
      <PageHeader
        title={t("البرامج والفعاليات")}
        subtitle={t("برامج، فعاليات، ورش عمل وجلسات حوارية: التسجيل والقبول والحضور والشهادات.")}
        action={
          <Link href="/app/events/new" className={btn.primary}>
            <Plus aria-hidden className="size-4" strokeWidth={2} />
            {t("فعالية جديدة")}
          </Link>
        }
      />
      <div className="flex flex-col gap-6">
        <section aria-label={t("ملخص")} className="card grid grid-cols-1 sm:grid-cols-3">
          {summary.map((s, i) => (
            <div key={s.label} className={cx("flex flex-col gap-0.5 px-5 py-[18px]", i < summary.length - 1 && "border-line max-sm:border-b sm:border-e")}>
              <span className="text-sm text-fg-2">{s.label}</span>
              <span className="num text-2xl font-semibold leading-8">{s.value}</span>
            </div>
          ))}
        </section>

        <div className="self-start">
          <TabLinks
            label={t("تصفية")}
            items={[
              { href: "/app/events?tab=upcoming", label: t("القادمة"), count: upcoming.length, active: tab === "upcoming" },
              { href: "/app/events?tab=past", label: t("السابقة"), count: past.length, active: tab === "past" },
            ]}
          />
        </div>

        {list.some((e) => e.is_demo) && (
          <p className="notice">
            <Info aria-hidden className="size-4 shrink-0" strokeWidth={1.75} />
            {t("بيئة تجريبية: الأسماء والأرقام لأغراض العرض فقط.")}
          </p>
        )}

        {list.length === 0 ? (
          <EmptyState title={tab === "past" ? t("ما فيه فعاليات سابقة.") : t("ما فيه فعاليات قادمة.")} icon={<CalendarDays aria-hidden className="size-5" strokeWidth={1.75} />}>
            <Link href="/app/events/new" className="font-medium text-fg-brand hover:underline">{t("أنشئ أول فعالية")}</Link>
          </EmptyState>
        ) : (
          <div className="card ds-table-wrap">
            <table className="ds-table min-w-[720px] [&_tbody_td]:h-[76px] [&_tbody_th]:h-[76px]">
              <thead>
                <tr>
                  <th scope="col" className="w-[18%]">{t("الموعد")}</th>
                  <th scope="col" className="w-[46%]">{t("الفعالية")}</th>
                  <th scope="col" className="w-[22%]">{t("المقبولون")}</th>
                  <th scope="col" className="w-[14%]">{tab === "past" ? t("الحضور") : t("بانتظار المراجعة")}</th>
                </tr>
              </thead>
              <tbody>
                {list.map((e) => {
                  const d = when(e.starts_at, locale);
                  const fill = e.capacity ? Math.min(100, (e.stats.accepted / e.capacity) * 100) : 0;
                  return (
                    <tr key={e.id}>
                      <td>
                        <div className="flex items-center gap-3">
                          <span className="flex h-12 w-11 flex-none flex-col items-center justify-center rounded-lg border border-line leading-[1.1]">
                            <span className="num text-[17px] font-semibold">{d.day}</span>
                            <span className="text-[11px] text-fg-2">{d.month}</span>
                          </span>
                          <span className="flex flex-col text-[13px] leading-normal text-fg-2">
                            <span>{d.weekday}</span>
                            <span className="num">{d.time}</span>
                          </span>
                        </div>
                      </td>
                      <th scope="row" className="font-normal">
                        <div className="flex flex-col gap-1">
                          <Link href={`/app/events/${e.id}`} className="font-medium text-fg hover:text-fg-brand hover:underline">{e.title}</Link>
                          <span className="flex flex-wrap gap-1.5">
                            <Badge tag>{t(EVENT_KINDS[e.kind])}</Badge>
                            <Badge tag>{t(EVENT_MODES[e.mode])}</Badge>
                            {e.audience === "members" && <Badge tag>{t(AUDIENCES.members)}</Badge>}
                            {!e.registration_open && tab === "upcoming" && <Badge tone="warning">{t("التسجيل مغلق")}</Badge>}
                          </span>
                        </div>
                      </th>
                      <td>
                        <div className="flex flex-col gap-1.5">
                          <span className="num">
                            <b className="font-semibold">{e.stats.accepted}</b>{" "}
                            <span className="text-fg-3">{e.capacity ? t("من {n}", { n: e.capacity }) : t("عدد مفتوح")}</span>
                            {e.stats.waitlisted > 0 && <span className="text-fg-3"> · {t("الانتظار:")} {e.stats.waitlisted}</span>}
                          </span>
                          {/* Always the same height, so rows line up whether or not the event has a seat limit. */}
                          <span aria-hidden className={cx("block h-1.5 rounded-full", e.capacity && "bg-chart-track")}>
                            {e.capacity && e.stats.accepted > 0 ? <span className="block h-1.5 min-w-1 rounded-full bg-chart-fill" style={{ width: `${fill}%` }} /> : null}
                          </span>
                        </div>
                      </td>
                      <td>
                        {tab === "past" ? (
                          <span className="num">
                            <b className="font-semibold">{e.stats.attended}</b>{" "}
                            <span className="text-fg-3">({t("{n}٪", { n: attendanceRate(e.stats.accepted, e.stats.attended) ?? 0 })})</span>
                          </span>
                        ) : e.stats.pending > 0 ? (
                          <Badge tone="warning">{t("{n} طلب", { n: e.stats.pending })}</Badge>
                        ) : (
                          <span className="text-fg-3">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
