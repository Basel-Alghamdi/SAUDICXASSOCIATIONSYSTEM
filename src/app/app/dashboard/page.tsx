import type { Metadata } from "next";
import Link from "next/link";
import { requireMembersAccess } from "@/lib/auth";
import { Card, Eyebrow, PageHeader, Stat, btn, cx } from "@/components/ui";
import { riyadhToday } from "@/features/memberships/activeCount";
import { loadDashboard } from "@/features/dashboard/service";
import { parseRange } from "@/features/dashboard/metrics";
import { BarChart, HBars } from "@/features/dashboard/charts";

export const metadata: Metadata = { title: "لوحة البيانات" };
export const dynamic = "force-dynamic";

const shift = (ymd: string, days: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + days * 86400_000).toISOString().slice(0, 10);

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  await requireMembersAccess("/app/dashboard");
  const sp = await searchParams;
  const today = riyadhToday();
  const range = parseRange(sp.from, sp.to, today);
  const d = await loadDashboard(range);
  const qs = `from=${range.from}&to=${range.to}`;
  const presets = [
    { label: "هذا الشهر", from: `${today.slice(0, 7)}-01`, to: today },
    { label: "هذه السنة", from: `${today.slice(0, 4)}-01-01`, to: today },
    { label: "آخر 12 شهر", from: shift(today, -365), to: today },
  ];
  const n = (v: number) => v.toLocaleString("en-US");
  const sar = (v: number) => (
    <>
      {Math.round(v).toLocaleString("en-US")} <span className="font-sans text-sm font-normal text-mist">ريال</span>
    </>
  );

  return (
    <>
      <PageHeader title="لوحة البيانات" subtitle="الأعضاء، الإيرادات، الفعاليات والحضور، الشهادات وطلبات التطوير." />

      <form className="mb-5 flex flex-wrap items-end gap-2 rounded-3xl border border-night-700 bg-night-900/90 p-3" aria-label="الفترة">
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
          من
          <input type="date" name="from" defaultValue={range.from} className="ms-1 min-h-11 rounded-2xl border border-night-700 bg-night-950 px-3 text-snow" />
        </label>
        <label className="text-sm text-mist">
          إلى
          <input type="date" name="to" defaultValue={range.to} className="ms-1 min-h-11 rounded-2xl border border-night-700 bg-night-950 px-3 text-snow" />
        </label>
        <button className={cx(btn.secondary, "min-h-11")}>عرض</button>
        <a href={`/app/dashboard/export?${qs}`} className={cx(btn.ghost, "ms-auto")}>تصدير CSV</a>
      </form>

      <Eyebrow>الآن</Eyebrow>
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="الأعضاء الفاعلون" value={n(d.members.active)} />
        <Stat label="تنتهي خلال 30 يوم" value={n(d.members.expiring30)} note={`خلال 60 يوم: ${d.members.expiring60}`} tone="cream" />
        <Stat label="طلبات عضوية معلّقة" value={n(d.applicationsPending)} tone="violet" />
        <Stat label="طلبات التطوير" value={`${d.tickets.done} منفّذ`} note={`${d.tickets.inProgress} قيد التنفيذ`} tone="mint" />
        <Stat label="إيراد هذا الشهر" value={sar(d.revenue.month)} />
        <Stat label="إيراد هذه السنة" value={sar(d.revenue.year)} />
        <Stat label="فعاليات هذا الشهر" value={n(d.events.thisMonth)} tone="violet" />
        <Stat label="الشهادات الصادرة (الكل)" value={n(d.certificates.total)} tone="mint" />
      </div>

      <Eyebrow>الفترة: {range.from} ← {range.to}</Eyebrow>
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="نسبة التجديد" value={d.renewal.rate === null ? "—" : `${d.renewal.rate}٪`} note={`${d.renewal.renewed} جدّدوا · ${d.renewal.lapsed} لم يجددوا`} tone="mint" />
        <Stat label="الإيرادات" value={sar(d.revenue.inRange)} />
        <Stat label="نسبة الحضور" value={d.events.attendanceRate === null ? "—" : `${d.events.attendanceRate}٪`} note={`${n(d.events.attended)} من ${n(d.events.accepted)} مقبول · ${d.events.inRange} فعالية`} tone="mint" />
        <Stat label="شهادات صدرت" value={n(d.certificates.inRange)} note={`طلبات تطوير منفّذة: ${d.tickets.inRangeDone}`} tone="violet" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="font-black">الإيرادات الشهرية</h2>
          <p className="mb-2 text-sm text-mist">مدفوعات مكتملة، بالريال.</p>
          <BarChart title="الإيرادات الشهرية" labels={d.series.labels} values={d.series.revenue} format={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(Math.round(v)))} />
        </Card>
        <Card>
          <h2 className="font-black">الأعضاء الفاعلون حسب النوع</h2>
          <p className="mb-3 text-sm text-mist">سارية أو تنتهي قريباً.</p>
          <HBars rows={d.members.byType} />
        </Card>
        <Card>
          <h2 className="font-black">نسبة الحضور شهرياً</h2>
          <p className="mb-2 text-sm text-mist">الحاضرون ÷ المقبولون في الفعاليات المنعقدة.</p>
          <BarChart title="نسبة الحضور شهرياً" labels={d.series.labels} values={d.series.attendance} max={100} tone="mint" format={(v) => `${Math.round(v)}%`} />
        </Card>
        <Card>
          <h2 className="font-black">عضويات جديدة شهرياً</h2>
          <p className="mb-2 text-sm text-mist">حسب تاريخ بداية العضوية.</p>
          <BarChart title="عضويات جديدة شهرياً" labels={d.series.labels} values={d.series.newMembers} tone="violet" format={(v) => String(Math.round(v))} />
        </Card>
      </div>

      <Card className="mt-4">
        <details>
          <summary className="cursor-pointer font-black">جدول البيانات الشهرية</summary>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[32rem] text-sm">
              <thead className="text-mist">
                <tr className="border-b border-night-700">
                  <th className="py-2 text-start">الشهر</th>
                  <th className="text-start">الإيرادات</th>
                  <th className="text-start">عضويات جديدة</th>
                  <th className="text-start">نسبة الحضور</th>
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
          <h2 className="mb-3 font-black">الحضور لكل فعالية (آخر {d.events.perEvent.length})</h2>
          <HBars tone="mint" rows={d.events.perEvent.map((e) => ({ name: e.title, count: e.rate ?? 0 }))} />
          <p className="mt-2 text-xs text-mist">الأرقام نسب مئوية.</p>
        </Card>
      )}
    </>
  );
}
