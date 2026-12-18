import { getCurrentStaff, canSeeMembers } from "@/lib/auth";
import { logAction } from "@/lib/audit";
import { riyadhToday } from "@/features/memberships/activeCount";
import { loadDashboard } from "@/features/dashboard/service";
import { parseRange, toCsv } from "@/features/dashboard/metrics";
import { getI18n } from "@/lib/i18n/server";

export async function GET(req: Request) {
  const staff = await getCurrentStaff();
  if (!staff || !canSeeMembers(staff)) return new Response("Forbidden", { status: 403 });
  const sp = new URL(req.url).searchParams;
  const range = parseRange(sp.get("from") ?? undefined, sp.get("to") ?? undefined, riyadhToday());
  const d = await loadDashboard(range);
  const { t } = await getI18n();
  const rows: (string | number | null)[][] = [
    [t("لوحة بيانات مدار"), `${range.from} → ${range.to}`],
    [],
    [t("المؤشر"), t("القيمة")],
    [t("الأعضاء الفاعلون"), d.members.active],
    ...d.members.byType.map((row) => [`  ${row.name}`, row.count]),
    [t("تنتهي خلال 30 يوم"), d.members.expiring30],
    [t("تنتهي خلال 60 يوم"), d.members.expiring60],
    [t("نسبة التجديد ٪ (الفترة)"), d.renewal.rate],
    [t("جدّدوا (الفترة)"), d.renewal.renewed],
    [t("لم يجددوا (الفترة)"), d.renewal.lapsed],
    [t("إيراد هذا الشهر (ريال)"), Math.round(d.revenue.month)],
    [t("إيراد هذه السنة (ريال)"), Math.round(d.revenue.year)],
    [t("الإيرادات (الفترة، ريال)"), Math.round(d.revenue.inRange)],
    [t("طلبات عضوية معلّقة"), d.applicationsPending],
    [t("فعاليات هذا الشهر"), d.events.thisMonth],
    [t("فعاليات (الفترة)"), d.events.inRange],
    [t("نسبة الحضور ٪ (الفترة)"), d.events.attendanceRate],
    [t("شهادات صدرت (الفترة)"), d.certificates.inRange],
    [t("طلبات تطوير منفّذة"), d.tickets.done],
    [t("طلبات تطوير قيد التنفيذ"), d.tickets.inProgress],
    [],
    [t("الشهر"), t("الإيرادات (ريال)"), t("عضويات جديدة"), t("نسبة الحضور ٪")],
    ...d.series.months.map((m, i) => [m, Math.round(d.series.revenue[i]), d.series.newMembers[i], d.series.attendance[i]]),
  ];
  await logAction({ actorType: "user", actorId: staff.userId, action: "dashboard.exported", entity: "dashboard", after: range });
  return new Response(toCsv(rows), {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="madar-dashboard-${range.from}-${range.to}.csv"` },
  });
}
