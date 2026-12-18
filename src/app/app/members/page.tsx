import type { Metadata } from "next";
import { ChevronLeft, ChevronRight, Info, SearchX } from "lucide-react";
import Link from "next/link";
import { requireMembersAccess } from "@/lib/auth";
import { RemindersButton } from "./RemindersButton";
import { MembersFilters } from "./MembersFilters";
import { adminDb } from "@/lib/supabase/admin";
import { PageHeader, TabLinks, btn, cx, formatDate } from "@/components/ui";
import { riyadhToday } from "@/features/memberships/activeCount";
import { DaysLeft, StatusBadge } from "@/features/members/ui";
import { MembersKanban, type KanbanColumn } from "@/features/members/MembersKanban";
import {
  daysBetween,
  isRegisterStatus,
  kanbanColumns,
  membersView,
  searchFilter,
  type RegisterStatus,
} from "@/features/members/register";
import { getI18n } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("الأعضاء") };
}

const PAGE_SIZE = 25;
/** Cards shown per Kanban column; the rest are one click away in the filtered table. */
const KANBAN_LIMIT = 50;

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

/** First letter of the name for the avatar. */
const initial = (name: string) => Array.from(name.trim())[0] ?? "؟";

export default async function MembersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; plan?: string; status?: string; page?: string; view?: string }>;
}) {
  const staff = await requireMembersAccess("/app/members");
  const { t, locale } = await getI18n();
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const status = isRegisterStatus(sp.status) ? sp.status : undefined;
  const view = membersView(sp.view);
  const db = adminDb();

  const [{ data: plans }, { data: lastRunRow }] = await Promise.all([
    db.from("membership_plans").select("code, name_ar").order("sort"),
    db.from("settings").select("value").eq("key", "reminders_last_run").maybeSingle(),
  ]);
  const lastRun = (lastRunRow?.value as { date?: string } | null)?.date ?? null;
  const planCodes = new Set((plans ?? []).map((p) => p.code));
  const plan = sp.plan && planCodes.has(sp.plan) ? sp.plan : undefined;
  const or = searchFilter(sp.q ?? "");

  // Counts per status (respecting search + plan filters) for the tabs.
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
  // Read-only Kanban: one select per status column, same search + plan filters as the table.
  const kanban: KanbanColumn[] =
    view === "kanban"
      ? await Promise.all(
          kanbanColumns(status).map(async (st) => {
            let q = db
              .from("membership_register")
              .select("membership_id, membership_number, holder_name, city, plan_name_ar", { count: "exact" })
              .eq("register_status", st)
              .order("ends_at", { ascending: st === "expiring" || st === "pending" })
              .limit(KANBAN_LIMIT);
            if (plan) q = q.eq("plan_code", plan);
            if (or) q = q.or(or);
            const { data: cards, count: n } = await q;
            const colCount = n ?? 0;
            return {
              status: st,
              count: colCount,
              cards: cards ?? [],
              moreHref: colCount > KANBAN_LIMIT ? href({ status: st, view: undefined, page: undefined }) : undefined,
            };
          }),
        )
      : [];
  const { data, count } = await query;
  const rows = (data ?? []) as RegisterRow[];
  const totalPages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const today = riyadhToday();
  const anyDemo = rows.some((r) => r.is_demo);
  const [demoBefore, demoAfter] = t("هذه {demo} لأغراض العرض فقط، وليست أعضاء حقيقيين.").split("{demo}");
  const from = rows.length ? (page - 1) * PAGE_SIZE + 1 : 0;
  const to = (page - 1) * PAGE_SIZE + rows.length;

  function href(over: Record<string, string | undefined>) {
    const params = new URLSearchParams();
    const merged = { q: sp.q, plan, status, view: view === "kanban" ? view : undefined, ...over };
    for (const [k, v] of Object.entries(merged)) if (v) params.set(k, v);
    const s = params.toString();
    return `/app/members${s ? `?${s}` : ""}`;
  }
  const tab = (label: string, value: RegisterStatus | undefined, n: number) => ({
    href: href({ status: value, page: undefined }),
    label,
    count: n,
    active: status === value,
  });
  // Points toward the start for «previous» (→ in Arabic) and toward the end for «next»; mirrored in English.
  const flip = "[&:dir(ltr)]:-scale-x-100";
  const pageBtn = cx(btn.secondary, btn.sm, "w-8 px-0");

  return (
    <div className="group/members">
      {anyDemo && (
        <p className="notice mb-5 bg-surface">
          <Info aria-hidden className="size-4 shrink-0 text-fg-3" strokeWidth={1.75} />
          <span>
            {demoBefore}
            <strong className="font-medium text-fg">{t("بيانات تجريبية")}</strong>
            {demoAfter}
          </span>
        </p>
      )}

      <PageHeader
        title={t("الأعضاء")}
        subtitle={t("سجل العضويات: الأفراد والمنشآت.")}
        action={staff.role === "admin" ? <RemindersButton lastRun={lastRun} /> : undefined}
      />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <TabLinks
          label={t("حالة العضوية")}
          items={[
            tab(t("الكل"), undefined, total),
            tab(t("سارية"), "active", countBy.active),
            tab(t("تنتهي قريباً"), "expiring", countBy.expiring),
            tab(t("منتهية"), "expired", countBy.expired),
          ]}
        />
        <div className="flex flex-wrap items-center gap-2">
          <MembersFilters q={sp.q ?? ""} plan={plan ?? ""} status={status} view={view} plans={plans ?? []} />
          <TabLinks
            label={t("طريقة العرض")}
            items={[
              { href: href({ view: undefined, page: undefined }), label: t("جدول"), active: view === "table" },
              { href: href({ view: "kanban", page: undefined }), label: t("أعمدة"), active: view === "kanban" },
            ]}
          />
        </div>
      </div>

      {view === "kanban" ? (
        <div className="transition-opacity group-has-[[data-pending]]/members:opacity-60">
          <MembersKanban columns={kanban} />
        </div>
      ) : (
      <div className="card flex min-h-[392px] flex-col overflow-hidden transition-opacity group-has-[[data-pending]]/members:opacity-60">
        {rows.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-10 text-center">
            <span className="flex size-10 items-center justify-center rounded-lg bg-hover text-fg-2">
              <SearchX aria-hidden className="size-5" strokeWidth={1.75} />
            </span>
            <p className="font-semibold">{t("لا يوجد أعضاء مطابقون")}</p>
          </div>
        ) : (
          <div className="ds-table-wrap flex-1 rounded-none">
            <table className="ds-table min-w-[760px] table-fixed">
              <thead>
                <tr>
                  <th scope="col" className="w-[32%]">{t("العضو")}</th>
                  <th scope="col" className="w-[12%]">{t("النوع")}</th>
                  <th scope="col" className="w-[14%]">{t("المدينة")}</th>
                  <th scope="col" className="w-[17%]">{t("تنتهي في")}</th>
                  <th scope="col" className="w-[11%]">{t("المتبقي")}</th>
                  <th scope="col" className="w-[14%]">{t("الحالة")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const days = r.ends_at ? daysBetween(today, r.ends_at) : null;
                  return (
                    // The whole row opens the member profile (the name link stretches over it).
                    <tr key={r.membership_id} className="relative">
                      <th scope="row" className="font-normal">
                        <div className="flex items-center gap-3">
                          <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-hover text-[13px] font-semibold text-fg-2">
                            {initial(r.holder_name)}
                          </span>
                          <div className="flex min-w-0 flex-col leading-[1.4]">
                            <Link
                              href={`/app/members/${r.membership_id}`}
                              className="truncate font-medium text-fg after:absolute after:inset-0 hover:underline"
                            >
                              {r.holder_name}
                            </Link>
                            {r.membership_number && <span className="mono text-xs text-fg-3">{r.membership_number}</span>}
                          </div>
                        </div>
                      </th>
                      <td className="truncate">{r.plan_name_ar}</td>
                      <td className={cx("truncate", !r.city && "text-fg-3")}>{r.city || "—"}</td>
                      <td className={cx("num", !r.ends_at && "text-fg-3")}>{r.ends_at ? formatDate(r.ends_at, locale) : "—"}</td>
                      <td className="num text-fg-2">
                        {days !== null && r.register_status !== "pending" ? <DaysLeft days={days} compact /> : <span className="text-fg-3">—</span>}
                      </td>
                      <td>
                        <StatusBadge status={r.register_status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {rows.length > 0 && (
          <div className="flex h-[52px] shrink-0 items-center justify-between gap-3 border-t border-line px-4">
            <span className="num text-[13px] text-fg-2">{t("عرض {from}–{to} من {total}", { from, to, total: count ?? 0 })}</span>
            <nav className="flex gap-2" aria-label={t("الصفحات")}>
              {page > 1 ? (
                <Link className={pageBtn} href={href({ page: String(page - 1) })} aria-label={t("الصفحة السابقة")} scroll={false}>
                  <ChevronRight aria-hidden className={cx("size-4", flip)} strokeWidth={1.75} />
                </Link>
              ) : (
                <button type="button" className={pageBtn} aria-label={t("الصفحة السابقة")} disabled>
                  <ChevronRight aria-hidden className={cx("size-4", flip)} strokeWidth={1.75} />
                </button>
              )}
              {page < totalPages ? (
                <Link className={pageBtn} href={href({ page: String(page + 1) })} aria-label={t("الصفحة التالية")} scroll={false}>
                  <ChevronLeft aria-hidden className={cx("size-4", flip)} strokeWidth={1.75} />
                </Link>
              ) : (
                <button type="button" className={pageBtn} aria-label={t("الصفحة التالية")} disabled>
                  <ChevronLeft aria-hidden className={cx("size-4", flip)} strokeWidth={1.75} />
                </button>
              )}
            </nav>
          </div>
        )}
      </div>
      )}
    </div>
  );
}
