import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { adminDb } from "@/lib/supabase/admin";
import { Card, btn } from "@/components/ui";
import { Plus } from "lucide-react";
import { TicketCard, type TicketCardData } from "@/features/tickets/TicketCard";
import { countActiveMemberships } from "@/features/memberships/activeCount";

export const metadata: Metadata = { title: "الرئيسية" };

function formatDuration(ms: number): string {
  const min = Math.round(ms / 60000);
  if (min < 60) return `${min} دقيقة`;
  const h = Math.round(min / 6) / 10;
  if (h < 48) return `${h} ساعة`;
  return `${Math.round(h / 24)} يوم`;
}

async function monthStats() {
  const start = new Date();
  start.setUTCDate(1);
  start.setUTCHours(0, 0, 0, 0);
  const { data } = await adminDb()
    .from("tickets")
    .select("status, size, created_at, deployed_at")
    .gte("created_at", start.toISOString());
  const rows = data ?? [];
  const done = rows.filter((r) => r.status === "done" && r.deployed_at);
  const avg = done.length
    ? done.reduce((s, r) => s + (new Date(r.deployed_at!).getTime() - new Date(r.created_at).getTime()), 0) / done.length
    : null;
  return {
    total: rows.length,
    done: done.length,
    noCode: done.filter((r) => r.size === "settings").length,
    avg,
    pending: rows.filter((r) => r.status === "awaiting_approval").length,
  };
}

export default async function HomePage() {
  const staff = await requireStaff("/app");
  const admin = staff.role === "admin";
  const db = adminDb();
  const [{ data: mine }, stats, activeMemberships] = await Promise.all([
    db
      .from("tickets")
      .select("id, number, title, status, created_at, rejected_reason, closed_reason")
      .eq("requester_id", staff.userId)
      .order("created_at", { ascending: false })
      .limit(3),
    admin ? monthStats() : Promise.resolve(null),
    admin ? countActiveMemberships(db).catch(() => null) : Promise.resolve(null),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold sm:text-3xl">أهلاً {staff.fullName.split(" ")[0]}</h1>
        <p className="mt-1 text-slate-600">وش تبغى نطوّر في المنصة اليوم؟</p>
      </div>

      <Link
        href="/app/tickets/new"
        className="group flex items-center justify-between gap-4 rounded-2xl border border-brand-200 bg-brand-50 p-5 transition hover:border-brand-500 active:scale-[.99]"
      >
        <div>
          <p className="text-xl font-bold">طلب جديد</p>
          <p className="mt-1 text-mist">اكتب أي تعديل تبغاه على المنصة بكلامك، ويتنفّذ بعد الاعتماد.</p>
        </div>
        <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-indigo-500 text-on-accent transition group-hover:bg-brand-800"><Plus className="size-5" /></span>
      </Link>

      {admin && (
        <Card>
          <dl className="flex items-center justify-between gap-4">
            <dt className="text-lg font-bold">الأعضاء الفاعلون</dt>
            <dd className="text-3xl font-bold tabular-nums">{activeMemberships ?? "—"}</dd>
          </dl>
          <p className="mt-1 text-sm text-slate-500">
            {activeMemberships === null ? "تعذّر تحميل العدد حالياً." : "عدد العضويات النشطة حالياً."}
          </p>
        </Card>
      )}

      {stats && (
        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-bold">طلبات التطوير هذا الشهر</h2>
            {stats.pending > 0 && (
              <Link href="/app/tickets" className="rounded-full bg-amber-100 px-3 py-1 text-sm font-semibold text-amber-900">
                {stats.pending} بانتظار اعتمادك
              </Link>
            )}
          </div>
          <dl className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-xl bg-slate-50 p-3">
              <dt className="text-sm text-slate-500">عدد الطلبات</dt>
              <dd className="mt-1 text-2xl font-bold">{stats.total}</dd>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <dt className="text-sm text-slate-500">متوسط وقت الإنجاز</dt>
              <dd className="mt-1 text-lg font-bold">{stats.avg === null ? "—" : formatDuration(stats.avg)}</dd>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <dt className="text-sm text-slate-500">بدون برمجة</dt>
              <dd className="mt-1 text-2xl font-bold">{stats.noCode}<span className="text-sm font-normal text-slate-500"> / {stats.done}</span></dd>
            </div>
          </dl>
        </Card>
      )}

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold">آخر طلباتي</h2>
          <Link href="/app/tickets/mine" className={btn.ghost}>عرض الكل</Link>
        </div>
        {(mine ?? []).length === 0 ? (
          <p className="text-slate-500">ما عندك طلبات للحين.</p>
        ) : (
          <div className="space-y-3">{(mine as TicketCardData[]).map((t) => <TicketCard key={t.id} t={t} />)}</div>
        )}
      </section>
    </div>
  );
}
