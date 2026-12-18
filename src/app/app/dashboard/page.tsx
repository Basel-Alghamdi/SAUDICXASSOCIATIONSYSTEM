import type { Metadata } from "next";
import Link from "next/link";
import { requireMembersAccess } from "@/lib/auth";
import { Card, Eyebrow, PageHeader, Stat, btn, cx } from "@/components/ui";
import { riyadhToday } from "@/features/memberships/activeCount";
import { loadDashboard } from "@/features/dashboard/service";
import { parseRange } from "@/features/dashboard/metrics";
import { BarChart, HBars } from "@/features/dashboard/charts";
import { getI18n } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("لوحة البيانات") };
}
export const dynamic = "force-dynamic";

const shift = (ymd: string, days: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + days * 86400_000).toISOString().slice(0, 10);

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  await requireMembersAccess("/app/dashboard");
  const sp = await searchParams;
  const today = riyadhToday();
  const range = parseRange(sp.from, sp.to, today);
  const d = await loadDashboard(range);
  const { t, locale, intl } = await getI18n();
  const qs = `from=${range.from}&to=${range.to}`;
  const presets = [
    { label: t("هذا الشهر"), from: `${today.slice(0, 7)}-01`, to: today },
    { label: t("هذه السنة"), from: `${today.slice(0, 4)}-01-01`, to: today },
    { label: t("آخر 12 شهر"), from: shift(today, -365), to: today },
  ];
  const n = (v: number) => v.toLocaleString("en-US");
  const sar = (v: number) => (
    <>
      {Math.round(v).toLocaleString("en-US")} <span className="font-sans text-sm font-normal text-mist">{t("ريال")}</span>
    </>
  );
  const pctLabel = (v: number) => t("{n}٪", { n: v });
  // Month names in the page language; the charts run right-to-left in Arabic and left-to-right in English.
  const monthFmt = new Intl.DateTimeFormat(intl, { month: "short", timeZone: "UTC" });
  const monthLabels = d.series.months.map((m) => monthFmt.format(new Date(`${m}-15T00:00:00Z`)));
  const ordered = <T,>(a: T[]) => (locale === "en" ? [...a].reverse() : a);

  return (
    <>
      <PageHeader title={t("لوحة البيانات")} subtitle={t("الأعضاء، الإيرادات، الفعاليات والحضور، الشهادات وطلبات التطوير.")} />

      <form className="mb-5 flex flex-wrap items-end gap-2 rounded-3xl border border-night-700 bg-night-900/90 p-3" aria-label={t("الفترة")}>
        {presets.map((p) => (
          <Link
            key={p.label}
            href={`/app/dashboard?from=${p.from}&to=${p.to}`}
            className={cx("flex min-h-11 items-center rounded-full px-4 text-sm", range.from === p.from && range.to === p.to ? "bg-brand-50 text-brand-300 ring-1 ring-inset ring-brand-200" : "border border-night-700 text-mist")}
          >
            {p.label}
          </Link>
        ))}
        <label className="text-sm text-mist">
          {t("من")}
          <input type="date" name="from" defaultValue={range.from} className="ms-1 min-h-11 rounded-2xl border border-night-700 bg-night-950 px-3 text-snow" />
        </label>
        <label className="text-sm text-mist">
          {t("إلى")}
          <input type="date" name="to" defaultValue={range.to} className="ms-1 min-h-11 rounded-2xl border border-night-700 bg-night-950 px-3 text-snow" />
        </label>
        <button className={cx(btn.secondary, "min-h-11")}>{t("عرض")}</button>
        <a href={`/app/dashboard/export?${qs}`} className={cx(btn.ghost, "ms-auto")}>{t("تصدير CSV")}</a>
      </form>

      <Eyebrow>{t("الآن")}</Eyebrow>
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t("الأعضاء الفاعلون")} value={n(d.members.active)} />
        <Stat label={t("تنتهي خلال 30 يوم")} value={n(d.members.expiring30)} note={t("خلال 60 يوم: {n}", { n: d.members.expiring60 })} tone="cream" />
        <Stat label={t("طلبات عضوية معلّقة")} value={n(d.applicationsPending)} tone="violet" />
        <Stat label={t("طلبات التطوير")} value={t("{n} منفّذ", { n: d.tickets.done })} note={t("{n} قيد التنفيذ", { n: d.tickets.inProgress })} tone="mint" />
        <Stat label={t("إيراد هذا الشهر")} value={sar(d.revenue.month)} />
        <Stat label={t("إيراد هذه السنة")} value={sar(d.revenue.year)} />
        <Stat label={t("فعاليات هذا الشهر")} value={n(d.events.thisMonth)} tone="violet" />
        <Stat label={t("الشهادات الصادرة (الكل)")} value={n(d.certificates.total)} tone="mint" />
      </div>

      <Eyebrow>{t("الفترة: {from} ← {to}", { from: range.from, to: range.to })}</Eyebrow>
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t("نسبة التجديد")} value={d.renewal.rate === null ? "—" : pctLabel(d.renewal.rate)} note={t("{renewed} جدّدوا · {lapsed} لم يجددوا", { renewed: d.renewal.renewed, lapsed: d.renewal.lapsed })} tone="mint" />
        <Stat label={t("الإيرادات")} value={sar(d.revenue.inRange)} />
        <Stat label={t("نسبة الحضور")} value={d.events.attendanceRate === null ? "—" : pctLabel(d.events.attendanceRate)} note={t("{attended} من {accepted} مقبول · {events} فعالية", { attended: n(d.events.attended), accepted: n(d.events.accepted), events: d.events.inRange })} tone="mint" />
        <Stat label={t("شهادات صدرت")} value={n(d.certificates.inRange)} note={t("طلبات تطوير منفّذة: {n}", { n: d.tickets.inRangeDone })} tone="violet" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="font-black">{t("الإيرادات الشهرية")}</h2>
          <p className="mb-2 text-sm text-mist">{t("مدفوعات مكتملة، بالريال.")}</p>
          <BarChart title={t("الإيرادات الشهرية")} labels={ordered(monthLabels)} values={ordered(d.series.revenue)} format={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(Math.round(v)))} />
        </Card>
        <Card>
          <h2 className="font-black">{t("الأعضاء الفاعلون حسب النوع")}</h2>
          <p className="mb-3 text-sm text-mist">{t("سارية أو تنتهي قريباً.")}</p>
          <HBars rows={d.members.byType} />
        </Card>
        <Card>
          <h2 className="font-black">{t("نسبة الحضور شهرياً")}</h2>
          <p className="mb-2 text-sm text-mist">{t("الحاضرون ÷ المقبولون في الفعاليات المنعقدة.")}</p>
          <BarChart title={t("نسبة الحضور شهرياً")} labels={ordered(monthLabels)} values={ordered(d.series.attendance)} max={100} tone="mint" format={(v) => `${Math.round(v)}%`} />
        </Card>
        <Card>
          <h2 className="font-black">{t("عضويات جديدة شهرياً")}</h2>
          <p className="mb-2 text-sm text-mist">{t("حسب تاريخ بداية العضوية.")}</p>
          <BarChart title={t("عضويات جديدة شهرياً")} labels={ordered(monthLabels)} values={ordered(d.series.newMembers)} tone="violet" format={(v) => String(Math.round(v))} />
        </Card>
      </div>

      <Card className="mt-4">
        <details>
          <summary className="cursor-pointer font-black">{t("جدول البيانات الشهرية")}</summary>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[32rem] text-sm">
              <thead className="text-mist">
                <tr className="border-b border-night-700">
                  <th className="py-2 text-start">{t("الشهر")}</th>
                  <th className="text-start">{t("الإيرادات")}</th>
                  <th className="text-start">{t("عضويات جديدة")}</th>
                  <th className="text-start">{t("نسبة الحضور")}</th>
                </tr>
              </thead>
              <tbody className="font-latin tabular-nums">
                {d.series.months.map((m, i) => (
                  <tr key={m} className="border-b border-night-700/60">
                    <td className="py-1.5">{m}</td>
                    <td>{n(Math.round(d.series.revenue[i]))}</td>
                    <td>{d.series.newMembers[i]}</td>
                    <td>{d.series.attendance[i] === null ? "—" : `${d.series.attendance[i]}%`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </Card>

      {d.events.perEvent.length > 0 && (
        <Card className="mt-4">
          <h2 className="mb-3 font-black">{t("الحضور لكل فعالية (آخر {n})", { n: d.events.perEvent.length })}</h2>
          <HBars tone="mint" rows={d.events.perEvent.map((e) => ({ name: e.title, count: e.rate ?? 0 }))} />
          <p className="mt-2 text-xs text-mist">{t("الأرقام نسب مئوية.")}</p>
        </Card>
      )}
    </>
  );
}
