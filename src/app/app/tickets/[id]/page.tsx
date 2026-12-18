import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ROLE_LABELS, canSeeAllTickets, requireStaff, type Role } from "@/lib/auth";
import { adminDb } from "@/lib/supabase/admin";
import { BackLink, Card, LabelBadge, cx, formatDateTime } from "@/components/ui";
import { SIZE_LABELS, TROUBLE_STATUSES, progressStep, userLabel } from "@/features/tickets/labels";
import { CLOSABLE_STATUSES, formatTicketNumber } from "@/features/tickets/state";
import { getTicket, type Ticket } from "@/features/tickets/repo";
import type { T } from "@/lib/i18n";
import { getI18n } from "@/lib/i18n/server";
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

async function screenshotUrls(t: Ticket): Promise<string[]> {
  if (!t.attachments?.length) return [];
  const { data } = await adminDb().storage.from("ticket-attachments").createSignedUrls(t.attachments, 3600);
  return (data ?? []).map((d) => d.signedUrl).filter(Boolean) as string[];
}

function Screenshots({ urls, t }: { urls: string[]; t: T }) {
  if (!urls.length) return null;
  return (
    <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
      {urls.map((u, i) => (
        <a key={u} href={u} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-xl border border-slate-200">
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
                "flex min-h-10 flex-1 items-center justify-center rounded-xl px-2 text-center text-sm font-semibold",
                state === "done" && "bg-emerald-100 text-emerald-900",
                state === "current" && "animate-pulse bg-sky-100 text-sky-900",
                state === "todo" && "bg-slate-100 text-slate-500",
              )}
            >
              {t(s)}
            </span>
            {i < steps.length - 1 && <span aria-hidden className="inline-block text-slate-400 [&:dir(ltr)]:-scale-x-100">←</span>}
          </li>
        );
      })}
    </ol>
  );
}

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

  // ----- Requester view: simple, no technical details ever -----
  if (!staffView) {
    return (
      <div className="detail-grid">
        <BackLink href="/app/tickets/mine">{t("طلباتي")}</BackLink>
        <LiveStatus ticketId={ticket.id} updatedAt={ticket.updated_at} active={live} />
        <Card>
          <div className="flex items-start justify-between gap-3">
            <p className="text-sm text-slate-500">
              <span className="ltr font-mono">{number}</span> · {formatDateTime(ticket.created_at, locale)}
            </p>
            <LabelBadge label={badge} />
          </div>
          <h1 className="mt-2 text-xl font-bold">{ticket.title}</h1>
          <p className={cx("mt-4 rounded-xl p-4 text-lg", label.key === "done" ? "bg-emerald-50" : "bg-slate-50")}>
            {t(label.message)}
          </p>
          {(ticket.status === "rejected" || ticket.status === "closed") && (ticket.rejected_reason || ticket.closed_reason) && (
            <p className="mt-3 text-slate-700">
              <strong>{t("السبب:")}</strong> {ticket.closed_reason ?? ticket.rejected_reason}
            </p>
          )}
          {ticket.status === "done" && ticket.done_summary_ar && (
            <p className="mt-3 text-slate-700">
              <strong>{t("وش تغيّر:")}</strong> {ticket.done_summary_ar}
            </p>
          )}
        </Card>
        {ticket.status === "needs_clarification" && ticket.clarification_question_ar && (
          <ClarificationForm ticketId={ticket.id} question={ticket.clarification_question_ar} />
        )}
        <Card>
          <h2 className="mb-2 font-semibold text-slate-500">{t("نص طلبك")}</h2>
          <p className="whitespace-pre-wrap text-lg leading-relaxed">{ticket.description}</p>
          {ticket.clarification_answer && (
            <p className="mt-3 rounded-xl bg-slate-50 p-3 text-slate-700">
              <strong>{t("توضيحك:")}</strong> {ticket.clarification_answer}
            </p>
          )}
          <Screenshots urls={urls} t={t} />
        </Card>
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

  return (
    <div className="detail-grid">
      <BackLink href="/app/tickets">{t("طلبات التطوير")}</BackLink>
      <LiveStatus ticketId={ticket.id} updatedAt={ticket.updated_at} active={live} />

      <Card>
        <div className="flex items-start justify-between gap-3">
          <p className="text-sm text-slate-500">
            <span className="ltr font-mono">{number}</span> · {formatDateTime(ticket.created_at, locale)}
          </p>
          <LabelBadge label={badge} />
        </div>
        <h1 className="mt-2 text-xl font-bold">{ticket.title}</h1>
        <div className="mt-4 flex items-center gap-3 rounded-xl bg-slate-50 p-3">
          <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-full bg-brand-100 text-lg font-bold text-cyan-300">
            {requester?.full_name?.[0] ?? t("؟")}
          </span>
          <div className="min-w-0">
            <p className="font-semibold">{requester?.full_name ?? "—"}</p>
            <p className="text-sm text-slate-600">
              {requester?.role ? t(ROLE_LABELS[requester.role as Role]) : ""} · <span className="ltr break-all">{requester?.email}</span>
            </p>
          </div>
        </div>
      </Card>

      <Card>
        <h2 className="mb-2 font-semibold text-slate-500">{t("نص الطلب")}</h2>
        <p className="whitespace-pre-wrap text-lg leading-relaxed">{ticket.description}</p>
        {ticket.clarification_question_ar && (
          <div className="mt-3 rounded-xl bg-amber-50 p-3">
            <p><strong>{t("سؤال التوضيح:")}</strong> {ticket.clarification_question_ar}</p>
            <p className="mt-1"><strong>{t("الجواب:")}</strong> {ticket.clarification_answer ?? t("بانتظار جواب صاحب الطلب")}</p>
          </div>
        )}
        <Screenshots urls={urls} t={t} />
      </Card>

      <Card className="border-brand-200 bg-brand-50/50">
        <h2 className="mb-2 text-lg font-bold text-cyan-300">{t("وش بيتغيّر")}</h2>
        {ticket.status === "submitted" ? (
          <p className="animate-pulse text-slate-600">{t("جاري إعداد الملخص…")}</p>
        ) : (
          <>
            <p className="text-lg leading-relaxed">{ticket.ai_summary_ar}</p>
            {ticket.size && (
              <p
                className={cx(
                  "mt-3 inline-block rounded-full px-3 py-1 text-sm font-semibold",
                  ticket.size === "sensitive" ? "bg-amber-100 text-amber-900" : "bg-emerald-100 text-emerald-900",
                )}
              >
                {t(SIZE_LABELS[ticket.size])}
              </p>
            )}
          </>
        )}
      </Card>

      {ticket.status === "awaiting_approval" && isAdminUser && <DecisionPanel ticketId={ticket.id} />}

      {(ticket.status === "rejected" || ticket.status === "closed") && (
        <Card>
          <p className="font-semibold">
            {ticket.status === "closed" ? t("أُغلق الطلب") : ticket.declined_by_ai ? t("اعتذر مدار قبل الاعتماد") : t("لم يُعتمد")}
          </p>
          <p className="mt-1 text-slate-700">{ticket.closed_reason ?? ticket.rejected_reason}</p>
        </Card>
      )}

      {step > 0 && (
        <Card>
          <ProgressLine step={step} t={t} />
          <p className="mt-3 text-slate-600">
            {label.key === "done" ? t("تم الانتهاء — {summary}", { summary: ticket.done_summary_ar ?? "" }) : t("جاري التنفيذ… تتحدّث هذه الصفحة تلقائياً.")}
          </p>
          {approver && <p className="mt-1 text-sm text-slate-500">{t("اعتمده: {name}", { name: approver.full_name })}</p>}
        </Card>
      )}

      <details className="group rounded-2xl border border-slate-200 bg-white p-4">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between font-semibold text-slate-600">
          {t("خيارات متقدمة")}
          <span aria-hidden className="transition group-open:rotate-180">⌄</span>
        </summary>
        <div className="mt-3 space-y-4 text-sm">
          {TROUBLE_STATUSES.includes(ticket.status) && (
            <p className="rounded-xl bg-rose-50 p-3 text-rose-900">
              {t("مشكلة فنية — تم تنبيه الفريق التقني. صاحب الطلب يرى «جاري التنفيذ».")}
            </p>
          )}
          {ticket.replan_count > 0 && (
            <p className="rounded-xl bg-sky-50 p-3 text-sky-900">{t("أُعيد التخطيط تلقائياً {n} مرة.", { n: ticket.replan_count })}</p>
          )}
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            <dt className="text-slate-500">{t("الحالة الداخلية")}</dt>
            <dd className="ltr font-mono">{ticket.status}</dd>
            <dt className="text-slate-500">{t("القناة")}</dt>
            <dd>{ticket.channel === "voice" ? t("صوتي") : t("نموذج")}</dd>
            {ticket.github_issue_url && (
              <>
                <dt className="text-slate-500">Issue</dt>
                <dd><a className="ltr text-cyan-300 underline" href={ticket.github_issue_url} target="_blank" rel="noreferrer">#{ticket.github_issue_number}</a></dd>
              </>
            )}
            {ticket.pr_url && (
              <>
                <dt className="text-slate-500">Pull request</dt>
                <dd><a className="ltr text-cyan-300 underline" href={ticket.pr_url} target="_blank" rel="noreferrer">#{ticket.pr_number}</a> <span className="ltr">({ticket.checks_status ?? "—"}, fixes: {ticket.fix_attempts})</span></dd>
              </>
            )}
            {ticket.merge_commit_sha && (
              <>
                <dt className="text-slate-500">Commit</dt>
                <dd className="ltr font-mono">{ticket.merge_commit_sha.slice(0, 10)}</dd>
              </>
            )}
            {ticket.last_error && (
              <>
                <dt className="text-slate-500">{t("آخر خطأ")}</dt>
                <dd className="ltr break-all font-mono text-rose-700">{ticket.last_error}</dd>
              </>
            )}
          </dl>

          <ol className="space-y-2 border-s-2 border-slate-200 ps-4">
            {(events ?? []).map((e) => (
              <li key={e.id}>
                <p className="font-medium">{e.message_ar ?? e.type}</p>
                <p className="text-xs text-slate-500">
                  {formatDateTime(e.created_at, locale)} · <span className="ltr">{e.actor_type} · {e.type}</span>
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
  );
}
