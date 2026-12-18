import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { adminDb } from "@/lib/supabase/admin";
import { EmptyState, PageHeader, btn, formatDateTime } from "@/components/ui";
import { getI18n } from "@/lib/i18n/server";
import { intlLocale, type Locale, type T } from "@/lib/i18n";
import { AuditFilters } from "./AuditFilters";
import { AuditLog, type AuditDay } from "./AuditLog";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("سجل الإجراءات") };
}

const PAGE_SIZE = 30;

// Labels are Arabic keys; the page shows them through t() (English in en/campaigns.ts).
const ACTORS: Record<string, string> = { user: "مستخدم", ai: "مدار (ذكاء اصطناعي)", github: "مدار (المطوّر)", system: "النظام" };
const ENTITIES: Record<string, string> = {
  tickets: "طلبات التطوير",
  membership_plans: "العضويات والخطط",
  message_templates: "نصوص الرسائل",
  backups: "النسخ الاحتياطية",
  auth: "تسجيل الدخول",
};

type Row = {
  id: number;
  actor_type: string;
  actor_id: string | null;
  action: string;
  entity: string;
  entity_id: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  approved_by: string | null;
  created_at: string;
};

const TZ = "Asia/Riyadh";
const DAY_KEY = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });

/** Rows (newest first) grouped by their day in Riyadh, under «اليوم · الجمعة 18 ديسمبر». */
function groupByDay(rows: Row[], locale: Locale, t: T) {
  const now = Date.now();
  const today = DAY_KEY.format(now);
  const yesterday = DAY_KEY.format(now - 86400_000);
  const time = new Intl.DateTimeFormat(intlLocale(locale), { timeZone: TZ, hour: "numeric", minute: "2-digit" });
  const day = (sameYear: boolean) =>
    new Intl.DateTimeFormat(intlLocale(locale), { timeZone: TZ, weekday: "long", day: "numeric", month: "long", ...(!sameYear && { year: "numeric" }) });
  const groups: { key: string; label: string; rows: Row[] }[] = [];
  for (const r of rows) {
    const key = DAY_KEY.format(new Date(r.created_at));
    let g = groups.at(-1);
    if (g?.key !== key) {
      const date = day(key.slice(0, 4) === today.slice(0, 4)).format(new Date(r.created_at));
      g = { key, label: key === today ? `${t("اليوم")} · ${date}` : key === yesterday ? `${t("أمس")} · ${date}` : date, rows: [] };
      groups.push(g);
    }
    g.rows.push(r);
  }
  return { groups, time };
}

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{ actor?: string; entity?: string; q?: string; page?: string }>;
}) {
  await requireAdmin("/app/audit");
  const sp = await searchParams;
  const { t, locale } = await getI18n();
  const page = Math.max(1, Number(sp.page) || 1);

  let query = adminDb()
    .from("audit_log")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (sp.actor && sp.actor in ACTORS) query = query.eq("actor_type", sp.actor);
  if (sp.entity) query = query.eq("entity", sp.entity);
  if (sp.q) query = query.ilike("action", `%${sp.q.replace(/[%_]/g, "")}%`);
  const { data, count } = await query;
  const rows = (data ?? []) as Row[];

  const actorIds = [...new Set(rows.flatMap((r) => [r.actor_id, r.approved_by]).filter((x): x is string => !!x && /^[0-9a-f-]{36}$/.test(x)))];
  const { data: people } = actorIds.length
    ? await adminDb().from("staff_profiles").select("user_id, full_name").in("user_id", actorIds)
    : { data: [] };
  const names = new Map((people ?? []).map((p) => [p.user_id, p.full_name]));
  const totalPages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const qs = (p: number) => new URLSearchParams({ ...(sp.actor && { actor: sp.actor }), ...(sp.entity && { entity: sp.entity }), ...(sp.q && { q: sp.q }), page: String(p) }).toString();

  const { groups, time } = groupByDay(rows, locale, t);
  const days: AuditDay[] = groups.map((g) => ({
    key: g.key,
    label: g.label,
    rows: g.rows.map((r) => ({
      id: r.id,
      time: time.format(new Date(r.created_at)),
      when: formatDateTime(r.created_at, locale),
      actorType: r.actor_type,
      actorLabel: ACTORS[r.actor_type] ? t(ACTORS[r.actor_type]) : r.actor_type,
      action: r.action,
      entityLabel: ENTITIES[r.entity] ? t(ENTITIES[r.entity]) : null,
      entity: r.entity,
      entityId: r.entity_id,
      who: r.actor_id ? (names.get(r.actor_id) ?? r.actor_id) : "",
      approver: r.approved_by ? (names.get(r.approved_by) ?? r.approved_by) : null,
      before: r.before,
      after: r.after,
    })),
  }));

  return (
    <div>
      <PageHeader title={t("سجل الإجراءات")} subtitle={t("كل تغيير على المنصة: من سوّاه، ومتى، ووش تغيّر.")} />

      <AuditFilters
        q={sp.q ?? ""}
        actor={sp.actor ?? ""}
        entity={sp.entity ?? ""}
        actors={Object.entries(ACTORS).map(([value, label]) => ({ value, label: t(label) }))}
        entities={Object.entries(ENTITIES).map(([value, label]) => ({ value, label: t(label) }))}
      />

      {rows.length === 0 ? <EmptyState title={t("لا توجد إجراءات مطابقة")} /> : <AuditLog days={days} />}

      {totalPages > 1 && (
        <nav className="mt-4 flex items-center justify-between" aria-label={t("الصفحات")}>
          {page > 1 ? <Link className={btn.secondary} href={`/app/audit?${qs(page - 1)}`}>{t("السابق")}</Link> : <span />}
          <span className="num text-sm text-fg-3">{page} / {totalPages}</span>
          {page < totalPages ? <Link className={btn.secondary} href={`/app/audit?${qs(page + 1)}`}>{t("التالي")}</Link> : <span />}
        </nav>
      )}
    </div>
  );
}
