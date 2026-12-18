import { getCurrentStaff, canSeeMembers } from "@/lib/auth";
import { logAction } from "@/lib/audit";
import { riyadhToday } from "@/features/memberships/activeCount";
import { loadDashboard } from "@/features/dashboard/service";
import { parseRange, toCsv } from "@/features/dashboard/metrics";

export async function GET(req: Request) {
  const staff = await getCurrentStaff();
  if (!staff || !canSeeMembers(staff)) return new Response("Forbidden", { status: 403 });
  const sp = new URL(req.url).searchParams;
  const range = parseRange(sp.get("from") ?? undefined, sp.get("to") ?? undefined, riyadhToday());
  const d = await loadDashboard(range);
  const rows: (string | number | null)[][] = [
    ["لوحة بيانات مدار", `${range.from} → ${range.to}`],
    [],
    ["المؤشر", "القيمة"],
    ["الأعضاء الفاعلون", d.members.active],
    ...d.members.byType.map((t) => [`  ${t.name}`, t.count]),
    ["تنتهي خلال 30 يوم", d.members.expiring30],
    ["تنتهي خلال 60 يوم", d.members.expiring60],
    ["نسبة التجديد ٪ (الفترة)", d.renewal.rate],
    ["جدّدوا (الفترة)", d.renewal.renewed],
    ["لم يجددوا (الفترة)", d.renewal.lapsed],
    ["إيراد هذا الشهر (ريال)", Math.round(d.revenue.month)],
    ["إيراد هذه السنة (ريال)", Math.round(d.revenue.year)],
    ["الإيرادات (الفترة، ريال)", Math.round(d.revenue.inRange)],
    ["طلبات عضوية معلّقة", d.applicationsPending],
    ["فعاليات هذا الشهر", d.events.thisMonth],
    ["فعاليات (الفترة)", d.events.inRange],
    ["نسبة الحضور ٪ (الفترة)", d.events.attendanceRate],
    ["شهادات صدرت (الفترة)", d.certificates.inRange],
    ["طلبات تطوير منفّذة", d.tickets.done],
    ["طلبات تطوير قيد التنفيذ", d.tickets.inProgress],
    [],
    ["الشهر", "الإيرادات (ريال)", "عضويات جديدة", "نسبة الحضور ٪"],
    ...d.series.months.map((m, i) => [m, Math.round(d.series.revenue[i]), d.series.newMembers[i], d.series.attendance[i]]),
  ];
  await logAction({ actorType: "user", actorId: staff.userId, action: "dashboard.exported", entity: "dashboard", after: range });
  return new Response(toCsv(rows), {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="madar-dashboard-${range.from}-${range.to}.csv"` },
  });
}
