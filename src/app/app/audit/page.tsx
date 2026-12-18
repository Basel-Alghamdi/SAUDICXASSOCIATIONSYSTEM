import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { adminDb } from "@/lib/supabase/admin";
import { EmptyState, PageHeader, btn, cx, formatDateTime } from "@/components/ui";
import { getI18n } from "@/lib/i18n/server";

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

function changedKeys(before: Row["before"], after: Row["after"]): Set<string> {
  const keys = new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})]);
  return new Set(
    [...keys].filter((k) => k !== "updated_at" && JSON.stringify(before?.[k]) !== JSON.stringify(after?.[k])),
  );
}

function JsonBlock({ title, value, changed }: { title: string; value: Row["before"]; changed: Set<string> }) {
  if (!value) return null;
  return (
    <div className="min-w-0 flex-1">
      <p className="mb-1 text-xs font-semibold text-slate-500">{title}</p>
      <div className="ltr overflow-x-auto rounded-lg bg-slate-50 p-2 font-mono text-xs">
        {Object.entries(value).map(([k, v]) => (
          <div key={k} className={cx("whitespace-pre-wrap break-all", changed.has(k) && "bg-amber-100")}>
            <span className="text-slate-500">{k}:</span> {JSON.stringify(v)}
          </div>
        ))}
      </div>
    </div>
  );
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
  const select = "min-h-11 rounded-xl border border-slate-300 bg-white px-3";

  return (
    <div>
      <PageHeader title={t("سجل الإجراءات")} subtitle={t("كل تغيير على المنصة: من سوّاه، ومتى، ووش تغيّر.")} />

      <form className="mb-4 grid gap-2 sm:grid-cols-4">
        <select name="actor" defaultValue={sp.actor ?? ""} className={select} aria-label={t("المنفّذ")}>
          <option value="">{t("كل المنفّذين")}</option>
          {Object.entries(ACTORS).map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}
        </select>
        <select name="entity" defaultValue={sp.entity ?? ""} className={select} aria-label={t("القسم")}>
          <option value="">{t("كل الأقسام")}</option>
          {Object.entries(ENTITIES).map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}
        </select>
        <input name="q" defaultValue={sp.q ?? ""} placeholder={t("بحث في الإجراء (مثل approved)")} className={select} dir="auto" />
        <button className={btn.secondary}>{t("تصفية")}</button>
      </form>

      {rows.length === 0 ? (
        <EmptyState title={t("لا توجد إجراءات مطابقة")} />
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => {
            const changed = changedKeys(r.before, r.after);
            const who = r.actor_id ? names.get(r.actor_id) ?? r.actor_id : "";
            return (
              <li key={r.id} className="rounded-2xl border border-slate-200 bg-white">
                <details>
                  <summary className="flex min-h-14 cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 p-3">
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold">{ACTORS[r.actor_type] ? t(ACTORS[r.actor_type]) : r.actor_type}</span>
                    <span className="ltr font-mono text-sm">{r.action}</span>
                    <span className="text-sm text-slate-500">{ENTITIES[r.entity] ? t(ENTITIES[r.entity]) : r.entity}</span>
                    <span className="ms-auto text-xs text-slate-500">{formatDateTime(r.created_at, locale)}</span>
                  </summary>
                  <div className="space-y-2 border-t border-slate-100 p-3 text-sm">
                    {who && <p><span className="text-slate-500">{t("المنفّذ:")}</span> <span dir="auto">{who}</span></p>}
                    {r.approved_by && <p><span className="text-slate-500">{t("المعتمِد:")}</span> {names.get(r.approved_by) ?? r.approved_by}</p>}
                    {r.entity_id && <p><span className="text-slate-500">{t("المعرّف:")}</span> <span className="ltr font-mono text-xs">{r.entity_id}</span></p>}
                    <div className="flex flex-col gap-3 sm:flex-row">
                      <JsonBlock title={t("قبل")} value={r.before} changed={changed} />
                      <JsonBlock title={t("بعد")} value={r.after} changed={changed} />
                    </div>
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      )}

      {totalPages > 1 && (
        <nav className="mt-4 flex items-center justify-between" aria-label={t("الصفحات")}>
          {page > 1 ? <Link className={btn.secondary} href={`/app/audit?${qs(page - 1)}`}>{t("السابق")}</Link> : <span />}
          <span className="text-slate-500">{page} / {totalPages}</span>
          {page < totalPages ? <Link className={btn.secondary} href={`/app/audit?${qs(page + 1)}`}>{t("التالي")}</Link> : <span />}
        </nav>
      )}
    </div>
  );
}
