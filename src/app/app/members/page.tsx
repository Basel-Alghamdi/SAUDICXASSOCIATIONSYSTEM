import type { Metadata } from "next";
import { Building2 } from "lucide-react";
import Link from "next/link";
import { requireMembersAccess } from "@/lib/auth";
import { RemindersButton } from "./RemindersButton";
import { adminDb } from "@/lib/supabase/admin";
import { EmptyState, PageHeader, btn, cx, formatDate } from "@/components/ui";
import { riyadhToday } from "@/features/memberships/activeCount";
import { DaysLeft, DemoBadge, StatusBadge } from "@/features/members/ui";
import {
  daysBetween,
  isRegisterStatus,
  searchFilter,
  type RegisterStatus,
} from "@/features/members/register";
import { getI18n } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("الأعضاء") };
}

const PAGE_SIZE = 25;

type RegisterRow = {
  membership_id: string;
  membership_number: string | null;
  holder_name: string;
  holder_email: string | null;
  city: string | null;
  plan_code: string;
  plan_name_ar: string;
  plan_kind: string;
  ends_at: string | null;
  register_status: RegisterStatus;
  is_demo: boolean;
};

export default async function MembersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; plan?: string; status?: string; page?: string }>;
}) {
  const staff = await requireMembersAccess("/app/members");
  const { t, locale } = await getI18n();
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const status = isRegisterStatus(sp.status) ? sp.status : undefined;
  const db = adminDb();

  const [{ data: plans }, { data: lastRunRow }] = await Promise.all([
    db.from("membership_plans").select("code, name_ar").order("sort"),
    db.from("settings").select("value").eq("key", "reminders_last_run").maybeSingle(),
  ]);
  const lastRun = (lastRunRow?.value as { date?: string } | null)?.date ?? null;
  const planCodes = new Set((plans ?? []).map((p) => p.code));
  const plan = sp.plan && planCodes.has(sp.plan) ? sp.plan : undefined;
  const or = searchFilter(sp.q ?? "");

  // Counts per status (respecting search + plan filters) for the chips.
  const counts = await Promise.all(
    (["active", "expiring", "expired"] as RegisterStatus[]).map(async (st) => {
      let q = db.from("membership_register").select("membership_id", { count: "exact", head: true }).eq("register_status", st);
      if (plan) q = q.eq("plan_code", plan);
      if (or) q = q.or(or);
      return [st, (await q).count ?? 0] as const;
    }),
  );
  const countBy = Object.fromEntries(counts) as Record<RegisterStatus, number>;
  const total = countBy.active + countBy.expiring + countBy.expired;

  let query = db
    .from("membership_register")
    .select("membership_id, membership_number, holder_name, holder_email, city, plan_code, plan_name_ar, plan_kind, ends_at, register_status, is_demo", { count: "exact" })
    .order("ends_at", { ascending: status === "expiring" || status === "pending" })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (status) query = query.eq("register_status", status);
  if (plan) query = query.eq("plan_code", plan);
  if (or) query = query.or(or);
  const { data, count } = await query;
  const rows = (data ?? []) as RegisterRow[];
  const totalPages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const today = riyadhToday();
  const anyDemo = rows.some((r) => r.is_demo);
  const [demoBefore, demoAfter] = t("هذه {demo} لأغراض العرض فقط، وليست أعضاء حقيقيين.").split("{demo}");

  const href = (over: Record<string, string | undefined>) => {
    const params = new URLSearchParams();
    const merged = { q: sp.q, plan, status, ...over };
    for (const [k, v] of Object.entries(merged)) if (v) params.set(k, v);
    const s = params.toString();
    return `/app/members${s ? `?${s}` : ""}`;
  };
  const chip = (label: string, value: RegisterStatus | undefined, n: number) => (
    <Link
      href={href({ status: value, page: undefined })}
      aria-current={status === value ? "page" : undefined}
      className={cx(
        "flex min-h-11 shrink-0 items-center gap-2 rounded-full px-4 font-medium",
        status === value ? "bg-brand-50 text-brand-300 ring-1 ring-inset ring-brand-200" : "bg-white text-slate-700 ring-1 ring-slate-200",
      )}
    >
      {label}
      <span className={cx("rounded-full px-2 text-sm", status === value ? "bg-brand-100" : "bg-slate-100")}>{n}</span>
    </Link>
  );

  return (
    <div>
      <PageHeader title={t("الأعضاء")} subtitle={t("سجل العضويات: الأفراد والمنشآت.")} />

      {anyDemo && (
        <p className="mb-4 rounded-xl bg-violet-50 p-3 text-sm text-violet-900">
          {demoBefore}<strong>{t("بيانات تجريبية")}</strong>{demoAfter}
        </p>
      )}

      {staff.role === "admin" && (
        <div className="mb-4">
          <RemindersButton lastRun={lastRun} />
        </div>
      )}

      <form className="mb-3 grid grid-cols-[1fr_auto] gap-2 sm:grid-cols-[1fr_auto_auto]" role="search">
        {status && <input type="hidden" name="status" value={status} />}
        <input
          name="q"
          defaultValue={sp.q ?? ""}
          placeholder={t("ابحث بالاسم أو البريد أو الجوال أو رقم العضوية")}
          className="col-span-2 min-h-12 rounded-xl border border-slate-300 bg-white px-4 text-base focus:border-brand-600 focus:outline-none sm:col-span-1"
          dir="auto"
        />
        <select name="plan" defaultValue={plan ?? ""} aria-label={t("نوع العضوية")} className="min-h-12 rounded-xl border border-slate-300 bg-white px-3">
          <option value="">{t("كل أنواع العضوية")}</option>
          {(plans ?? []).map((p) => (
            <option key={p.code} value={p.code}>{p.name_ar}</option>
          ))}
        </select>
        <button className={btn.secondary}>{t("بحث")}</button>
      </form>

      <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {chip(t("الكل"), undefined, total)}
        {chip(t("سارية"), "active", countBy.active)}
        {chip(t("تنتهي قريباً"), "expiring", countBy.expiring)}
        {chip(t("منتهية"), "expired", countBy.expired)}
      </div>

      {rows.length === 0 ? (
        <EmptyState title={t("لا يوجد أعضاء مطابقون")} />
      ) : (
        <ul className="grid grid-cols-1 gap-2 md:grid-cols-2 2xl:grid-cols-3">
          {rows.map((r) => {
            const days = r.ends_at ? daysBetween(today, r.ends_at) : null;
            return (
              <li key={r.membership_id}>
                <Link
                  href={`/app/members/${r.membership_id}`}
                  className="block rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-brand-500 active:scale-[.99]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-lg font-semibold">
                        {r.plan_kind === "organization" && <Building2 aria-hidden className="inline size-4 align-[-2px]" strokeWidth={1.75} /> }
                        {r.holder_name}
                      </p>
                      <p className="text-sm text-slate-500">
                        <span className="ltr font-mono">{r.membership_number}</span> · {r.plan_name_ar}
                        {r.city ? ` · ${r.city}` : ""}
                      </p>
                    </div>
                    <StatusBadge status={r.register_status} />
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-2 text-sm text-slate-600">
                    <span>{r.ends_at ? t("تنتهي {date}", { date: formatDate(r.ends_at, locale) }) : "—"}</span>
                    <span className="flex items-center gap-2">
                      {days !== null && r.register_status !== "pending" && <span><DaysLeft days={days} /></span>}
                      {r.is_demo && <DemoBadge />}
                    </span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {totalPages > 1 && (
        <nav className="mt-4 flex items-center justify-between" aria-label={t("الصفحات")}>
          {page > 1 ? <Link className={btn.secondary} href={href({ page: String(page - 1) })}>{t("السابق")}</Link> : <span />}
          <span className="text-slate-500">{page} / {totalPages}</span>
          {page < totalPages ? <Link className={btn.secondary} href={href({ page: String(page + 1) })}>{t("التالي")}</Link> : <span />}
        </nav>
      )}
    </div>
  );
}
