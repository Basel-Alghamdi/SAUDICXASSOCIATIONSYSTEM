import type { Metadata } from "next";
import Link from "next/link";
import { Download } from "lucide-react";
import { requireMembersAccess } from "@/lib/auth";
import { PageHeader, Stat, cx } from "@/components/ui";
import { riyadhToday } from "@/features/memberships/activeCount";
import { loadDashboard } from "@/features/dashboard/service";
import { parseRange } from "@/features/dashboard/metrics";
import { countByStatus } from "@/features/tickets/repo";
import { getI18n } from "@/lib/i18n/server";
import { PeriodPicker } from "./PeriodPicker";
import { RevenueChart } from "./charts/RevenueChart";
import { BarPlot, ChartCard, ChartFrame, ColumnLabels, LinePlot, PointLabels } from "./charts/Plot";
import { Donut, foldTypes } from "./charts/Donut";
import { MiniStack, Ring, Sparkline } from "./charts/Mini";
import { niceMax, peakIndex, sar } from "./charts/chart-utils";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("لوحة البيانات") };
}
export const dynamic = "force-dynamic";

const shift = (ymd: string, days: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + days * 86400_000).toISOString().slice(0, 10);
const utc = (ymd: string) => new Date(`${ymd}T00:00:00Z`);

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const staff = await requireMembersAccess("/app/dashboard");
  const admin = staff.role === "admin";
  const sp = await searchParams;
  const today = riyadhToday();
  const range = parseRange(sp.from, sp.to, today);
  // Dev requests awaiting approval: the same count as the sidebar badge (admins only approve).
  const [d, awaitingApproval] = await Promise.all([loadDashboard(range), admin ? countByStatus(["awaiting_approval"]) : Promise.resolve(0)]);
  const { t, locale, intl } = await getI18n();
  const rtl = locale !== "en";
  const qs = `from=${range.from}&to=${range.to}`;
  const presets = [
    { label: t("هذا الشهر"), from: `${today.slice(0, 7)}-01`, to: today },
    { label: t("هذه السنة"), from: `${today.slice(0, 4)}-01-01`, to: today },
    { label: t("آخر 12 شهر"), from: shift(today, -365), to: today },
  ];
  const isYear = range.from === presets[1].from && range.to === presets[1].to;
  const n = (v: number) => v.toLocaleString("en-US");
  const pctLabel = (v: number) => t("{n}٪", { n: v });

  // Dates and month names in the page language.
  const multiYear = range.from.slice(0, 4) !== range.to.slice(0, 4);
  const dayMonth = new Intl.DateTimeFormat(intl, { day: "numeric", month: "long", timeZone: "UTC" });
  const dayMonthYear = new Intl.DateTimeFormat(intl, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const period = t("الأعضاء والإيرادات والفعاليات · {from} – {to}", {
    from: (multiYear ? dayMonthYear : dayMonth).format(utc(range.from)),
    to: dayMonthYear.format(utc(range.to)),
  });
  const monthOf = (m: string) => new Date(`${m}-15T00:00:00Z`);
  const shortFmt = new Intl.DateTimeFormat(intl, { month: "short", timeZone: "UTC" });
  const longFmt = new Intl.DateTimeFormat(intl, multiYear ? { month: "long", year: "numeric", timeZone: "UTC" } : { month: "long", timeZone: "UTC" });
  const months = d.series.months;
  const monthsShort = months.map((m) => shortFmt.format(monthOf(m)));
  const monthsLong = months.map((m) => longFmt.format(monthOf(m)));

  // Needs your attention: one card, one cell per thing waiting on the team.
  const attention = [
    { key: "apps", count: d.applicationsPending, label: t("طلبات عضوية معلّقة"), href: "/app/applications", action: t("راجعها"), warn: true },
    { key: "expiring", count: d.members.expiring60, label: t("عضوية تنتهي خلال 60 يوم"), href: "/app/members?status=expiring", action: admin ? t("أرسل تذكير") : t("اعرضها"), warn: true },
    ...(admin ? [{ key: "tickets", count: awaitingApproval, label: t("طلبات تطوير بانتظار اعتمادك"), href: "/app/tickets?tab=pending", action: t("افتحها"), warn: false }] : []),
  ];

  // Active members by type: the two largest, then «أخرى».
  const types = foldTypes(d.members.byType, t("أخرى"), n);

  // New memberships per month.
  const newMembers = d.series.newMembers;
  const newTop = niceMax(Math.max(0, ...newMembers), true);
  const newPeak = peakIndex(newMembers);
  const newAvg = newMembers.length ? Math.round(newMembers.reduce((s, v) => s + v, 0) / newMembers.length) : 0;

  // Attendance per month (null = no events that month: a gap, not 0%).
  const attendance = d.series.attendance;
  const attRate = d.events.attendanceRate;

  const ranked = [...d.events.perEvent].sort((a, b) => (b.rate ?? -1) - (a.rate ?? -1));

  const table = (
    <div className="card ds-table-wrap">
      <table className="ds-table [&_td]:whitespace-nowrap [&_td]:px-3 [&_th]:whitespace-normal [&_th]:px-3">
        <thead>
          <tr>
            <th>{t("الشهر")}</th>
            <th>{t("الإيرادات")}</th>
            <th>{t("عضويات جديدة")}</th>
            <th>{t("نسبة الحضور")}</th>
          </tr>
        </thead>
        <tbody className="num">
          {months.map((m, i) => (
            <tr key={m}>
              <td className="font-sans">{monthsLong[i]}</td>
              <td>{sar(d.series.revenue[i])}</td>
              <td>{n(newMembers[i])}</td>
              <td>{attendance[i] === null ? "—" : pctLabel(attendance[i]!)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <>
      <PageHeader
        title={t("لوحة البيانات")}
        subtitle={period}
        action={
          <>
            <PeriodPicker presets={presets} from={range.from} to={range.to} />
            <a href={`/app/dashboard/export?${qs}`} className="btn btn--secondary">
              <Download size={16} aria-hidden />
              {t("تصدير CSV")}
            </a>
          </>
        }
      />

      <div className="flex flex-col gap-6">
        <section aria-label={t("يحتاج انتباهك")} className={cx("card grid", attention.length === 3 ? "lg:grid-cols-3" : "lg:grid-cols-2")}>
          {attention.map((a, i) => (
            <div key={a.key} className={cx("flex min-h-[72px] items-center gap-3 px-5 py-4", i > 0 && "border-t border-line lg:border-s lg:border-t-0")}>
              <span
                className={cx(
                  "num flex size-10 shrink-0 items-center justify-center rounded-lg text-lg font-semibold",
                  a.warn && a.count > 0 ? "bg-warning-bg text-warning-fg" : "bg-muted text-fg-2",
                )}
              >
                {n(a.count)}
              </span>
              <span className="min-w-0 flex-1 text-sm text-fg">{a.label}</span>
              <Link href={a.href} className="btn btn--ghost btn--sm shrink-0">
                {a.action}
              </Link>
            </div>
          ))}
        </section>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Stat
            label={t("الأعضاء الفاعلون")}
            value={n(d.members.active)}
            note={t("{n} تنتهي خلال 60 يوم", { n: n(d.members.expiring60) })}
            visual={<MiniStack parts={types.map((r) => r.count)} />}
          />
          <Stat
            label={t("الإيرادات")}
            value={
              <>
                {sar(d.revenue.inRange)}
                <span className="ms-1 whitespace-nowrap text-sm font-normal text-fg-2">{t("ريال")}</span>
              </>
            }
            note={t("هذا الشهر {n} ريال", { n: sar(d.revenue.month) })}
            visual={<Sparkline values={d.series.revenue} rtl={rtl} id="spark-rev" />}
          />
          <Stat
            label={t("نسبة التجديد")}
            value={d.renewal.rate === null ? "—" : pctLabel(d.renewal.rate)}
            note={t("{renewed} جدّدوا · {lapsed} لم يجددوا", { renewed: n(d.renewal.renewed), lapsed: n(d.renewal.lapsed) })}
            visual={<Ring value={d.renewal.rate} />}
          />
          <Stat
            label={t("نسبة الحضور")}
            value={attRate === null ? "—" : pctLabel(attRate)}
            note={t("{attended} من {accepted} مقبول", { attended: n(d.events.attended), accepted: n(d.events.accepted) })}
            visual={<Sparkline values={attendance} max={100} rtl={rtl} id="spark-att" />}
          />
        </div>

        <div className="flex flex-wrap gap-6">
          <RevenueChart values={d.series.revenue} months={monthsShort} monthsLong={monthsLong} table={table} />
          <ChartCard title={t("الأعضاء الفاعلون حسب النوع")} sub={t("سارية أو تنتهي قريباً")} className="flex-[1_1_300px]">
            <div className="mt-4">
              <Donut
                rows={types}
                total={d.members.active}
                centerLabel={t("عضو فاعل")}
                pct={pctLabel}
                ariaLabel={t("الأعضاء الفاعلون حسب النوع: {list}", { list: d.members.byType.map((r) => `${r.name} ${r.count}`).join("، ") || "—" })}
              />
            </div>
          </ChartCard>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <ChartCard title={t("عضويات جديدة شهرياً")} sub={t("حسب تاريخ بداية العضوية")}>
            <ChartFrame
              axisClass="grid-cols-[32px_minmax(0,1fr)]"
              heightClass="h-[170px]"
              yLabels={[n(newTop), n(newTop / 2), "0"]}
              xLabels={<ColumnLabels labels={monthsShort} max={6} />}
            >
              <BarPlot
                rtl={rtl}
                values={newMembers}
                max={newTop}
                peak={newPeak}
                tips={newMembers.map((v, i) => t("{month} · {n} عضوية جديدة", { month: monthsLong[i], n: n(v) }))}
                ariaLabel={
                  newPeak >= 0
                    ? t("أعمدة العضويات الجديدة شهرياً، أعلى شهر {month} بـ {n}", { month: monthsLong[newPeak], n: n(newMembers[newPeak]) })
                    : t("أعمدة العضويات الجديدة شهرياً")
                }
                reference={newAvg > 0 ? { value: newAvg, label: t("المتوسط {n}", { n: n(newAvg) }) } : undefined}
              />
            </ChartFrame>
          </ChartCard>

          <ChartCard title={t("نسبة الحضور شهرياً")} sub={t("الحاضرون ÷ المقبولون")}>
            <ChartFrame
              axisClass="grid-cols-[40px_minmax(0,1fr)]"
              heightClass="h-[170px]"
              yLabels={[pctLabel(100), pctLabel(50), pctLabel(0)]}
              xLabels={<PointLabels labels={monthsShort} rtl={rtl} max={6} />}
            >
              <LinePlot
                values={attendance}
                max={100}
                rtl={rtl}
                height={170}
                gradientId="dash-att"
                areaOpacity={0.15}
                dots
                gapLabel={t("لا بيانات حضور")}
                tips={attendance.map((v, i) => (v === null ? t("{month} · لا بيانات حضور", { month: monthsLong[i] }) : t("{month} · {n}٪", { month: monthsLong[i], n: v })))}
                ariaLabel={attRate === null ? t("منحنى نسبة الحضور شهرياً") : t("منحنى نسبة الحضور شهرياً، المتوسط {n}٪", { n: attRate })}
                reference={attRate === null ? undefined : { value: attRate, label: isYear ? t("متوسط السنة {n}٪", { n: attRate }) : t("المتوسط {n}٪", { n: attRate }) }}
              />
            </ChartFrame>
          </ChartCard>
        </div>

        {ranked.length > 0 && (
          <ChartCard
            title={t("الحضور لكل فعالية")}
            sub={t("آخر {n} فعالية، من الأعلى · {c} شهادة صدرت", { n: ranked.length, c: n(d.certificates.inRange) })}
            action={
              <Link href="/app/events" className="btn btn--ghost btn--sm">
                {t("كل الفعاليات")}
              </Link>
            }
          >
            <ol className="mt-2 grid gap-x-10 md:grid-cols-2">
              {ranked.map((e, i) => (
                <li key={`${e.date}-${i}`} className="flex flex-col gap-2 border-b border-line py-3">
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="min-w-0 truncate text-fg" title={e.title}>
                      {e.title}
                    </span>
                    <span className="num shrink-0 font-semibold text-fg">{e.rate === null ? "—" : pctLabel(e.rate)}</span>
                  </div>
                  <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-chart-track">
                    {e.rate !== null && e.rate > 0 && <div className="h-full rounded-full bg-chart-fill" style={{ width: `${Math.min(e.rate, 100)}%` }} />}
                  </div>
                </li>
              ))}
            </ol>
          </ChartCard>
        )}
      </div>
    </>
  );
}
