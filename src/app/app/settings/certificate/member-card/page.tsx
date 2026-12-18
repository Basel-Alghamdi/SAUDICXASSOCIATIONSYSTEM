import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ImageOff, Search, SearchX } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { adminDb } from "@/lib/supabase/admin";
import { Card, PageHeader, btn, cx, formatDateTime } from "@/components/ui";
import { searchFilter, type RegisterStatus } from "@/features/members/register";
import { StatusBadge } from "@/features/members/ui";
import { ShareCardStudio } from "@/features/social/ShareCardStudio";
import { CARD_DESIGN_NAMES, type CardDesign } from "@/features/social/card";
import { MEMBER_CARD_ISSUED, MEMBER_PHOTO_BUCKET, isUuid, photoPath } from "@/features/social/memberCard";
import { getI18n } from "@/lib/i18n/server";
import { issueMemberCard, uploadMemberPhoto } from "./actions";
import { PhotoUpload } from "./PhotoUpload";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("قالب المنتسب") };
}
export const dynamic = "force-dynamic";

const PATH = "/app/settings/certificate/member-card";
const COLS = "membership_id, member_id, organization_id, holder_name, holder_email, membership_number, plan_name_ar, plan_kind, register_status";

export default async function MemberCardPage({ searchParams }: { searchParams: Promise<{ q?: string; m?: string }> }) {
  await requireAdmin(PATH);
  const sp = await searchParams;
  const { t, locale } = await getI18n();
  const db = adminDb();
  const q = (sp.q ?? "").trim();
  const or = searchFilter(q);

  // Search by name, email, phone or membership number; without a search, the newest memberships.
  let list = db.from("membership_register").select(COLS).neq("register_status", "pending");
  list = or ? list.or(or).order("holder_name") : list.order("created_at", { ascending: false });
  const { data: results } = await list.limit(12);

  const selectedId = isUuid(sp.m) ? sp.m : null;
  const { data: reg } = selectedId ? await db.from("membership_register").select(COLS).eq("membership_id", selectedId).maybeSingle() : { data: null };

  let photoVersion: string | null = null;
  let history: { id: number; created_at: string; after: { design?: CardDesign } | null }[] = [];
  if (reg) {
    const [folder] = photoPath(reg).split("/");
    const [{ data: files }, { data: log }] = await Promise.all([
      db.storage.from(MEMBER_PHOTO_BUCKET).list(folder, { search: "photo", limit: 1 }),
      db.from("audit_log").select("id, created_at, after").eq("entity", "memberships").eq("entity_id", reg.membership_id).eq("action", MEMBER_CARD_ISSUED).order("created_at", { ascending: false }).limit(10),
    ]);
    const file = (files ?? []).find((f) => f.name === "photo");
    photoVersion = file ? String(file.updated_at ?? file.created_at ?? "1") : null;
    history = log ?? [];
  }
  const photoUrl = reg && photoVersion ? `${PATH}/photo/${reg.membership_id}?v=${encodeURIComponent(photoVersion)}` : null;
  const href = (m: string) => `${PATH}?${new URLSearchParams({ ...(q ? { q } : {}), m })}`;

  return (
    <div>
      <PageHeader
        crumbs={
          <nav aria-label={t("مسار التنقل")} className="flex min-w-0 items-center gap-1.5 text-sm text-fg-3">
            <Link href="/app/settings/certificate" className="font-medium text-fg-brand hover:underline">{t("قالب الشهادة")}</Link>
            <ChevronLeft aria-hidden className="size-4 shrink-0 [&:dir(ltr)]:-scale-x-100" strokeWidth={1.75} />
            <span aria-current="page">{t("قالب المنتسب")}</span>
          </nav>
        }
        title={t("قالب المنتسب")}
        subtitle={t("اختر العضو، تظهر صورته على البطاقة مباشرة، ثم اختر القالب وأصدره له.")}
      />

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <Card title={t("اختيار العضو")}>
          <form action={PATH} method="get" role="search" className="mb-3 flex gap-2">
            {selectedId && <input type="hidden" name="m" value={selectedId} />}
            <input
              name="q"
              defaultValue={q}
              type="search"
              placeholder={t("الاسم أو البريد أو رقم العضوية")}
              aria-label={t("ابحث عن عضو")}
              className="input min-w-0 flex-1"
            />
            <button type="submit" className={btn.secondary} aria-label={t("بحث")}>
              <Search aria-hidden className="size-4" strokeWidth={1.75} />
            </button>
          </form>
          {(results ?? []).length === 0 ? (
            <div className="flex items-center gap-3 rounded-[10px] bg-subtle px-4 py-3.5 text-sm text-fg-2">
              <SearchX aria-hidden className="size-4 shrink-0 text-fg-3" strokeWidth={1.75} />
              <span>{t("ما فيه أعضاء بهذا البحث.")}</span>
            </div>
          ) : (
            <ul className="-mx-2 flex flex-col">
              {(results ?? []).map((r) => (
                <li key={r.membership_id}>
                  <Link
                    href={href(r.membership_id)}
                    aria-current={r.membership_id === selectedId ? "true" : undefined}
                    className={cx(
                      "flex items-center justify-between gap-3 rounded-lg px-2 py-2.5 hover:bg-hover",
                      r.membership_id === selectedId && "bg-selected",
                    )}
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{r.holder_name}</span>
                      <span className="block truncate text-[13px] text-fg-3">
                        {r.membership_number && <span className="mono">{r.membership_number}</span>}
                        {r.membership_number && " · "}
                        {r.plan_name_ar}
                      </span>
                    </span>
                    <StatusBadge status={r.register_status as RegisterStatus} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="flex min-w-0 flex-col gap-4">
          {!reg ? (
            <Card title={t("البطاقة")}>
              <p className="text-sm text-fg-2">{t("اختر عضواً من القائمة لتظهر بطاقته هنا.")}</p>
            </Card>
          ) : (
            <Card
              title={reg.holder_name}
              action={
                <Link href={`/app/members/${reg.membership_id}`} className="text-sm font-medium text-fg-brand hover:underline">
                  {t("تفاصيل العضو")}
                </Link>
              }
            >
              <div className="-mt-1 mb-4 flex flex-col gap-3">
                {!photoUrl && (
                  <div role="note" className="flex items-start gap-3 rounded-[10px] bg-warning-bg px-4 py-3.5 text-sm text-warning-fg">
                    <ImageOff aria-hidden className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} />
                    <span>{t("ما فيه صورة لهذا العضو: تظهر الأحرف الأولى من اسمه مكانها. تقدر ترفع صورة أو تصدر البطاقة بدونها.")}</span>
                  </div>
                )}
                <PhotoUpload hasPhoto={Boolean(photoUrl)} upload={uploadMemberPhoto.bind(null, reg.membership_id)} />
              </div>
              <ShareCardStudio
                key={`${reg.membership_id}|${photoVersion ?? ""}`}
                name={reg.holder_name ?? ""}
                plan={reg.plan_name_ar ?? ""}
                organization={reg.plan_kind === "organization"}
                defaultMessage="welcome"
                photoUrl={photoUrl}
                onIssue={issueMemberCard.bind(null, reg.membership_id)}
              />
            </Card>
          )}

          {reg && (
            <Card title={t("البطاقات الصادرة")}>
              {history.length === 0 ? (
                <p className="-mt-1 text-sm text-fg-3">{t("لم تُصدر بطاقة لهذا العضو بعد.")}</p>
              ) : (
                <ul className="-mt-1 divide-y divide-line">
                  {history.map((h) => {
                    const d = h.after?.design;
                    return (
                      <li key={h.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                        <span>{d && d in CARD_DESIGN_NAMES ? t("تصميم «{name}»", { name: t(CARD_DESIGN_NAMES[d]) }) : t("بطاقة")}</span>
                        <span className="num text-[13px] text-fg-3">{formatDateTime(h.created_at, locale)}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
