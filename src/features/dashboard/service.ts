import "server-only";
import { adminDb } from "@/lib/supabase/admin";
import { riyadhToday } from "@/features/memberships/activeCount";
import { byMonth, expiringWithin, inRange, monthLabel, monthsOf, pct, rangeInstants, renewalRate, riyadhDate, type Range } from "./metrics";

const PENDING_APPLICATION = ["submitted", "under_review", "awaiting_board", "awaiting_payment"];
const TICKET_DONE = ["done"];
const TICKET_ENDED = ["done", "rejected", "closed", "rolled_back"];

export type Dashboard = {
  range: Range;
  today: string;
  members: { active: number; byType: { name: string; count: number }[]; expiring30: number; expiring60: number; newInRange: number };
  renewal: { rate: number | null; renewed: number; lapsed: number };
  revenue: { month: number; year: number; inRange: number };
  applicationsPending: number;
  events: { thisMonth: number; inRange: number; attendanceRate: number | null; accepted: number; attended: number; perEvent: { title: string; rate: number | null; date: string }[] };
  certificates: { inRange: number; total: number };
  tickets: { done: number; inProgress: number; inRangeDone: number };
  series: { months: string[]; labels: string[]; revenue: number[]; newMembers: number[]; attendance: (number | null)[] };
};

async function all<T>(q: PromiseLike<{ data: T[] | null; error: { message: string } | null }>, what: string): Promise<T[]> {
  const { data, error } = await q;
  if (error) throw new Error(`${what}: ${error.message}`);
  return data ?? [];
}

export async function loadDashboard(range: Range): Promise<Dashboard> {
  const db = adminDb();
  const today = riyadhToday();
  const { start, end } = rangeInstants(range);
  const yearStart = `${today.slice(0, 4)}-01-01`;
  const monthStart = `${today.slice(0, 7)}-01`;

  const [register, payments, applications, renewals, events, regs, certs, tickets] = await Promise.all([
    all<{ plan_name_ar: string; register_status: string; starts_at: string | null; ends_at: string | null }>(
      db.from("membership_register").select("plan_name_ar, register_status, starts_at, ends_at").limit(20000),
      "register",
    ),
    all<{ amount_sar: number | string; paid_at: string | null }>(db.from("payments").select("amount_sar, paid_at").eq("status", "paid").limit(50000), "payments"),
    all<{ status: string }>(db.from("applications").select("status").in("status", PENDING_APPLICATION).limit(5000), "applications"),
    all<{ updated_at: string }>(db.from("applications").select("updated_at").eq("kind", "renewal").eq("status", "completed").gte("updated_at", start).lt("updated_at", end).limit(20000), "renewals"),
    all<{ id: string; title: string; starts_at: string }>(db.from("events").select("id, title, starts_at").order("starts_at").limit(5000), "events"),
    all<{ event_id: string; status: string; checked_in_at: string | null }>(db.from("event_registrations").select("event_id, status, checked_in_at").eq("status", "accepted").limit(100000), "registrations"),
    all<{ issued_at: string }>(db.from("certificates").select("issued_at").limit(100000), "certificates"),
    all<{ status: string; updated_at: string }>(db.from("tickets").select("status, updated_at").limit(20000), "tickets"),
  ]);

  // Members
  const active = register.filter((r) => r.register_status === "active" || r.register_status === "expiring");
  const typeCounts = new Map<string, number>();
  for (const r of active) typeCounts.set(r.plan_name_ar, (typeCounts.get(r.plan_name_ar) ?? 0) + 1);
  const endDates = active.map((r) => r.ends_at);
  const lapsed = register.filter((r) => r.register_status === "expired" && inRange(r.ends_at, range)).length;

  // Revenue (paid_at in Riyadh dates)
  const paid = payments.filter((p) => p.paid_at).map((p) => ({ date: riyadhDate(p.paid_at!), amount: Number(p.amount_sar) }));
  const sum = (from: string, to: string) => paid.filter((p) => p.date >= from && p.date <= to).reduce((s, p) => s + p.amount, 0);

  // Events & attendance
  const stats = new Map<string, { accepted: number; attended: number }>();
  for (const r of regs) {
    const s = stats.get(r.event_id) ?? { accepted: 0, attended: 0 };
    s.accepted++;
    if (r.checked_in_at) s.attended++;
    stats.set(r.event_id, s);
  }
  const eventsInRange = events.filter((e) => inRange(riyadhDate(e.starts_at), range));
  const heldInRange = eventsInRange.filter((e) => riyadhDate(e.starts_at) <= today);
  const accepted = heldInRange.reduce((s, e) => s + (stats.get(e.id)?.accepted ?? 0), 0);
  const attended = heldInRange.reduce((s, e) => s + (stats.get(e.id)?.attended ?? 0), 0);

  // Series
  const months = monthsOf(range);
  const inR = (d: string) => d >= range.from && d <= range.to;
  const revenue = byMonth(paid.filter((p) => inR(p.date)), (p) => p.date, (p) => p.amount, months);
  const newMembers = byMonth(register.filter((r) => r.starts_at && inR(r.starts_at)), (r) => r.starts_at, () => 1, months);
  const attAcc = byMonth(heldInRange, (e) => riyadhDate(e.starts_at), (e) => stats.get(e.id)?.accepted ?? 0, months);
  const attAtt = byMonth(heldInRange, (e) => riyadhDate(e.starts_at), (e) => stats.get(e.id)?.attended ?? 0, months);

  return {
    range,
    today,
    members: {
      active: active.length,
      byType: [...typeCounts.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
      expiring30: expiringWithin(endDates, today, 30),
      expiring60: expiringWithin(endDates, today, 60),
      newInRange: register.filter((r) => r.starts_at && inR(r.starts_at)).length,
    },
    renewal: { rate: renewalRate(renewals.length, lapsed), renewed: renewals.length, lapsed },
    revenue: { month: sum(monthStart, today), year: sum(yearStart, today), inRange: sum(range.from, range.to) },
    applicationsPending: applications.length,
    events: {
      thisMonth: events.filter((e) => riyadhDate(e.starts_at).slice(0, 7) === today.slice(0, 7)).length,
      inRange: eventsInRange.length,
      attendanceRate: pct(attended, accepted),
      accepted,
      attended,
      perEvent: heldInRange.slice(-12).map((e) => ({ title: e.title, date: riyadhDate(e.starts_at), rate: pct(stats.get(e.id)?.attended ?? 0, stats.get(e.id)?.accepted ?? 0) })),
    },
    certificates: { inRange: certs.filter((c) => inRange(riyadhDate(c.issued_at), range)).length, total: certs.length },
    tickets: {
      done: tickets.filter((t) => TICKET_DONE.includes(t.status)).length,
      inProgress: tickets.filter((t) => !TICKET_ENDED.includes(t.status)).length,
      inRangeDone: tickets.filter((t) => TICKET_DONE.includes(t.status) && inRange(riyadhDate(t.updated_at), range)).length,
    },
    series: { months, labels: months.map(monthLabel), revenue, newMembers, attendance: months.map((_, i) => pct(attAtt[i], attAcc[i])) },
  };
}
