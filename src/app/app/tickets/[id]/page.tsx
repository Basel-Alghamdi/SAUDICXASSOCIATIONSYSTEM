import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Check, ChevronDown, ChevronLeft, Sparkles } from "lucide-react";
import { ROLE_LABELS, canSeeAllTickets, requireStaff, type Role } from "@/lib/auth";
import { adminDb } from "@/lib/supabase/admin";
import { Badge, LabelBadge, cx, formatDate, formatDateTime } from "@/components/ui";
import { SIZE_LABELS, TROUBLE_STATUSES, progressStep, userLabel } from "@/features/tickets/labels";
import { CLOSABLE_STATUSES, formatTicketNumber } from "@/features/tickets/state";
import { getTicket, type Ticket } from "@/features/tickets/repo";
import type { T } from "@/lib/i18n";
import { getI18n } from "@/lib/i18n/server";
import { Crumbs } from "../Crumbs";
import { DecisionPanel } from "./DecisionPanel";
import { LiveStatus } from "./LiveStatus";
import { AdvancedActions } from "./AdvancedActions";
import { ClarificationForm } from "./ClarificationForm";
import { CloseTicketForm } from "./CloseTicketForm";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("تفاصيل الطلب") };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// The request form adds the page it is about to the text: «(الصفحة المقصودة: «الأعضاء» — /app/members)»
// (src/lib/pageContext.ts). It is shown in «تفاصيل» instead of inside the quoted request.
// Only app routes (/app or /app/…): the note is free text, so never turn «//elsewhere» into a link.
const PAGE_NOTE = /\s*\(الصفحة المقصودة: «([^»]+)» — (\/app(?:\/[^\s)\\]*)?)\)\s*$/;
function splitPageNote(text: string): { text: string; page: { title: string; route: string } | null } {
  const m = text.match(PAGE_NOTE);
  return m ? { text: text.slice(0, m.index).trimEnd(), page: { title: m[1], route: m[2] } } : { text, page: null };
}

async function screenshotUrls(t: Ticket): Promise<string[]> {
  if (!t.attachments?.length) return [];
  const { data } = await adminDb().storage.from("ticket-attachments").createSignedUrls(t.attachments, 3600);
  return (data ?? []).map((d) => d.signedUrl).filter(Boolean) as string[];
}

function Screenshots({ urls, t }: { urls: string[]; t: T }) {
  if (!urls.length) return null;
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {urls.map((u, i) => (
        <a key={u} href={u} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-lg border border-line">
          {/* eslint-disable-next-line @next/next/no-img-element -- signed, short-lived storage URLs */}
          <img src={u} alt={t("صورة مرفقة {n}", { n: i + 1 })} className="aspect-video w-full object-cover" />
        </a>
      ))}
    </div>
  );
}

function ProgressLine({ step, t }: { step: number; t: T }) {
  const steps = ["اعتُمد", "جاري التنفيذ", "تم"];
  return (
    <ol className="flex items-center gap-2" aria-label={t("مراحل التنفيذ")}>
      {steps.map((s, i) => {
        // "اعتُمد" is always complete here; the middle step is current until done; "تم" only when done.
        const state = step >= 3 || i === 0 ? "done" : i === 1 ? "current" : "todo";
        return (
          <li key={s} className="flex flex-1 items-center gap-2">
            <span
              className={cx(
                "flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg px-2 text-center text-sm font-medium",
                state === "done" && "bg-success-bg text-success-fg",
                state === "current" && "bg-info-bg text-info-fg",
                state === "todo" && "bg-hover text-fg-3",
              )}
            >
              {state === "done" && <Check aria-hidden className="size-4 shrink-0" />}
              {state === "current" && <span aria-hidden className="size-1.5 shrink-0 animate-pulse rounded-full bg-info-dot" />}
              {t(s)}
            </span>
            {i < steps.length - 1 && <ChevronLeft aria-hidden className="size-4 shrink-0 text-fg-3 [&:dir(ltr)]:-scale-x-100" />}
          </li>
        );
      })}
    </ol>
  );
}

/** Title, status and «T-0009 · date» on one side; the decision buttons (if any) on the other. */
function TicketHeader({ crumbs, title, badge, meta, action }: { crumbs: ReactNode; title: string; badge: ReactNode; meta: ReactNode; action?: ReactNode }) {
  return (
    // mb-2 + the detail grid's 16px gap = the design's 24px under the header.
    <header className="mb-2">
      {crumbs}
      <div className="page-header">
        <div className="flex min-w-0 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="page-header__title">{title}</h1>
            {badge}
          </div>
          <p className="text-sm text-fg-2">{meta}</p>
        </div>
        {action}
      </div>
    </header>
  );
}

/** Label / value rows with a hairline between them. */
function DetailsList({ rows }: { rows: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="grid grid-cols-[110px_minmax(0,1fr)]">
      {rows.map((r) => (
        <div key={r.label} className="col-span-2 grid grid-cols-subgrid border-b border-line py-2.5 text-sm last:border-b-0">
          <dt className="text-fg-2">{r.label}</dt>
          <dd>{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}

const quote = "whitespace-pre-wrap rounded-[10px] bg-subtle px-4 py-3.5 text-[15px] leading-[26px]";

export default async function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const staff = await requireStaff(`/app/tickets/${id}`);
  const { t, locale } = await getI18n();
  const ticket = await getTicket(id);
  if (!ticket) notFound();
  const staffView = canSeeAllTickets(staff);
  if (!staffView && ticket.requester_id !== staff.userId) notFound();

  const label = userLabel(ticket.status);
  const badge = { ...label, label: t(label.label) };
  const number = formatTicketNumber(ticket.number);
  const live = !["done", "rejected", "closed"].includes(ticket.status);
  const urls = await screenshotUrls(ticket);
  const { text: requestText, page } = splitPageNote(ticket.description);
  const meta = (
    <>
      <span className="mono">{number}</span> · <span className="num">{formatDateTime(ticket.created_at, locale)}</span>
    </>
  );
  const pageRow = (link: boolean) =>
    page
      ? [
          {
            label: t("الصفحة"),
            value:
              link && !page.route.includes("[") ? (
                <Link href={page.route} className="text-fg-brand hover:underline">{t(page.title)}</Link>
              ) : (
                t(page.title)
              ),
          },
        ]
      : [];

  // ----- Requester view: simple, no technical details ever -----
  if (!staffView) {
    return (
      <div className="detail-grid">
        <LiveStatus ticketId={ticket.id} updatedAt={ticket.updated_at} active={live} />
        <TicketHeader
          crumbs={<Crumbs label={t("مسار التنقل")} parent={{ href: "/app/tickets/mine", label: t("طلباتي") }}><span className="mono">{number}</span></Crumbs>}
          title={ticket.title}
          badge={<LabelBadge label={badge} />}
          meta={meta}
        />
        <div className="flex flex-wrap items-start gap-4">
          <div className="flex min-w-0 flex-[999_1_520px] flex-col gap-4">
            <section className="card card__body flex flex-col gap-3">
              <p className={cx("rounded-[10px] px-4 py-3.5 text-[15px] leading-[26px]", label.key === "done" ? "bg-success-bg text-success-fg" : "bg-subtle")}>
                {t(label.message)}
              </p>
              {(ticket.status === "rejected" || ticket.status === "closed") && (ticket.rejected_reason || ticket.closed_reason) && (
                <p className="text-fg-2">
                  <span className="font-medium text-fg">{t("السبب:")}</span> {ticket.closed_reason ?? ticket.rejected_reason}
                </p>
              )}
              {ticket.status === "done" && ticket.done_summary_ar && (
                <p className="text-fg-2">
                  <span className="font-medium text-fg">{t("وش تغيّر:")}</span> {ticket.done_summary_ar}
                </p>
              )}
            </section>
            {ticket.status === "needs_clarification" && ticket.clarification_question_ar && (
              <ClarificationForm ticketId={ticket.id} question={ticket.clarification_question_ar} />
            )}
            <section className="card card__body flex flex-col gap-3">
              <h2 className="card__title">{t("نص طلبك")}</h2>
              <p className={quote}>{requestText}</p>
              {ticket.clarification_answer && (
                <p className="text-fg-2">
                  <span className="font-medium text-fg">{t("توضيحك:")}</span> {ticket.clarification_answer}
                </p>
              )}
              <Screenshots urls={urls} t={t} />
            </section>
          </div>
          <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-4">
            <section className="card card__body flex flex-col gap-1">
              <h2 className="card__title">{t("تفاصيل")}</h2>
              <DetailsList rows={[...pageRow(false), { label: t("التاريخ"), value: <span className="num">{formatDate(ticket.created_at, locale)}</span> }]} />
            </section>
          </div>
        </div>
      </div>
    );
  }

  // ----- Admin / tech reviewer view -----
  const db = adminDb();
  const [{ data: requester }, { data: approver }, { data: events }] = await Promise.all([
    db.from("staff_profiles").select("full_name, email, role").eq("user_id", ticket.requester_id).maybeSingle(),
    ticket.approved_by
      ? db.from("staff_profiles").select("full_name").eq("user_id", ticket.approved_by).maybeSingle()
      : Promise.resolve({ data: null }),
    db.from("ticket_events").select("id, type, actor_type, message_ar, data, created_at").eq("ticket_id", ticket.id).order("created_at"),
  ]);
  const step = progressStep(ticket.status);
  const isAdminUser = staff.role === "admin";

  // detail-grid: every child here spans the full width; the two columns are the flex row below.
  return (
    <div className="detail-grid">
      <LiveStatus ticketId={ticket.id} updatedAt={ticket.updated_at} active={live} />
      <TicketHeader
        crumbs={<Crumbs label={t("مسار التنقل")} parent={{ href: "/app/tickets", label: t("طلبات التطوير") }}><span className="mono">{number}</span></Crumbs>}
        title={ticket.title}
        badge={<LabelBadge label={badge} />}
        meta={meta}
        action={ticket.status === "awaiting_approval" && isAdminUser ? <DecisionPanel ticketId={ticket.id} /> : undefined}
      />

      <div className="flex flex-wrap items-start gap-4">
        <div className="flex min-w-0 flex-[999_1_520px] flex-col gap-4">
          {(ticket.status === "rejected" || ticket.status === "closed") && (
            <section className="card card__body">
              <p className="font-semibold">
                {ticket.status === "closed" ? t("أُغلق الطلب") : ticket.declined_by_ai ? t("اعتذر مدار قبل الاعتماد") : t("لم يُعتمد")}
              </p>
              <p className="mt-1 text-fg-2">{ticket.closed_reason ?? ticket.rejected_reason}</p>
            </section>
          )}

          {step > 0 && (
            <section className="card card__body flex flex-col gap-3">
              <ProgressLine step={step} t={t} />
              <p className="text-fg-2">
                {label.key === "done" ? t("تم الانتهاء — {summary}", { summary: ticket.done_summary_ar ?? "" }) : t("جاري التنفيذ… تتحدّث هذه الصفحة تلقائياً.")}
              </p>
              {approver && <p className="text-sm text-fg-3">{t("اعتمده: {name}", { name: approver.full_name })}</p>}
            </section>
          )}

          <section className="card card__body flex flex-col gap-3">
            <h2 className="card__title">{t("نص الطلب")}</h2>
            <p className={quote}>{requestText}</p>
            {ticket.clarification_question_ar && (
              <div className="rounded-[10px] bg-warning-bg px-4 py-3 text-sm leading-6">
                <p><span className="font-medium">{t("سؤال التوضيح:")}</span> {ticket.clarification_question_ar}</p>
                <p className="mt-1"><span className="font-medium">{t("الجواب:")}</span> {ticket.clarification_answer ?? t("بانتظار جواب صاحب الطلب")}</p>
              </div>
            )}
            <Screenshots urls={urls} t={t} />
          </section>

          {/* The <h2> is directly followed by the summary <p>; «شرح مدار» is placed beside the title by the grid. */}
          <section className="card card__body grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
            <span className="col-start-2 row-start-1 inline-flex items-center gap-1.5 text-[13px] text-fg-brand">
              <Sparkles aria-hidden className="size-3.5" />
              {t("شرح مدار")}
            </span>
            <h2 className="card__title col-start-1 row-start-1">{t("وش بيتغيّر")}</h2>
            {ticket.status === "submitted" ? (
              <p className="col-span-2 animate-pulse text-fg-2">{t("جاري إعداد الملخص…")}</p>
            ) : (
              <p className="col-span-2 text-[15px] leading-[26px]">{ticket.ai_summary_ar}</p>
            )}
            {ticket.status !== "submitted" && ticket.size && (
              <Badge tone={ticket.size === "sensitive" ? "warning" : "success"} className="col-span-2 justify-self-start">
                {t(SIZE_LABELS[ticket.size])}
              </Badge>
            )}
          </section>

          <details className="group card px-5">
            <summary className="flex h-14 cursor-pointer list-none items-center justify-between gap-3 text-[15px] font-semibold [&::-webkit-details-marker]:hidden">
              {t("خيارات متقدمة")}
              <ChevronDown aria-hidden className="size-[18px] shrink-0 text-fg-3 transition group-open:rotate-180" />
            </summary>
            <div className="flex flex-col gap-4 pb-5 text-sm">
              {TROUBLE_STATUSES.includes(ticket.status) && (
                <p className="rounded-lg bg-danger-bg px-3 py-2.5 text-danger-fg">
                  {t("مشكلة فنية — تم تنبيه الفريق التقني. صاحب الطلب يرى «جاري التنفيذ».")}
                </p>
              )}
              {ticket.replan_count > 0 && (
                <p className="rounded-lg bg-info-bg px-3 py-2.5 text-info-fg">{t("أُعيد التخطيط تلقائياً {n} مرة.", { n: ticket.replan_count })}</p>
              )}
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
                <dt className="text-fg-2">{t("الحالة الداخلية")}</dt>
                <dd className="mono">{ticket.status}</dd>
                <dt className="text-fg-2">{t("القناة")}</dt>
                <dd>{ticket.channel === "voice" ? t("صوتي") : t("نموذج")}</dd>
                {ticket.github_issue_url && (
                  <>
                    <dt className="text-fg-2">Issue</dt>
                    <dd><a className="ltr text-fg-brand underline" href={ticket.github_issue_url} target="_blank" rel="noreferrer">#{ticket.github_issue_number}</a></dd>
                  </>
                )}
                {ticket.pr_url && (
                  <>
                    <dt className="text-fg-2">Pull request</dt>
                    <dd><a className="ltr text-fg-brand underline" href={ticket.pr_url} target="_blank" rel="noreferrer">#{ticket.pr_number}</a> <span className="ltr">({ticket.checks_status ?? "—"}, fixes: {ticket.fix_attempts})</span></dd>
                  </>
                )}
                {ticket.merge_commit_sha && (
                  <>
                    <dt className="text-fg-2">Commit</dt>
                    <dd className="mono">{ticket.merge_commit_sha.slice(0, 10)}</dd>
                  </>
                )}
                {ticket.last_error && (
                  <>
                    <dt className="text-fg-2">{t("آخر خطأ")}</dt>
                    <dd className="mono ltr break-all text-danger-fg">{ticket.last_error}</dd>
                  </>
                )}
              </dl>

              <ol className="flex flex-col gap-2 border-s-2 border-line ps-4">
                {(events ?? []).map((e) => (
                  <li key={e.id}>
                    <p className="font-medium">{e.message_ar ?? e.type}</p>
                    <p className="text-xs text-fg-3">
                      <span className="num">{formatDateTime(e.created_at, locale)}</span> · <span className="ltr">{e.actor_type} · {e.type}</span>
                    </p>
                  </li>
                ))}
              </ol>

              {isAdminUser && CLOSABLE_STATUSES.includes(ticket.status) && <CloseTicketForm ticketId={ticket.id} />}
              {isAdminUser && (
                <AdvancedActions
                  ticketId={ticket.id}
                  canRollback={ticket.status === "done" && Boolean(ticket.merge_commit_sha)}
                  canRetry={(ticket.status === "failed" || ticket.status === "rolled_back") && ticket.size !== "settings"}
                />
              )}
            </div>
          </details>
        </div>

        <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-4">
          <section className="card card__body flex flex-col gap-3.5">
            <h2 className="card__title">{t("مقدّم الطلب")}</h2>
            <div className="flex items-center gap-3">
              <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-selected text-base font-semibold text-fg-brand">
                {requester?.full_name?.[0] ?? t("؟")}
              </span>
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="text-[15px] font-medium">{requester?.full_name ?? "—"}</span>
                {requester?.role && <span className="text-[13px] text-fg-3">{t(ROLE_LABELS[requester.role as Role])}</span>}
              </div>
            </div>
            {requester?.email && (
              <p className="text-[13px] text-fg-2">
                <span className="ltr break-all">{requester.email}</span>
              </p>
            )}
          </section>
          <section className="card card__body flex flex-col gap-1">
            <h2 className="card__title">{t("تفاصيل")}</h2>
            <DetailsList
              rows={[
                ...pageRow(true),
                ...(ticket.size ? [{ label: t("الحجم"), value: t(SIZE_LABELS[ticket.size]) }] : []),
                { label: t("التاريخ"), value: <span className="num">{formatDate(ticket.created_at, locale)}</span> },
              ]}
            />
          </section>
        </div>
      </div>
    </div>
  );
}
