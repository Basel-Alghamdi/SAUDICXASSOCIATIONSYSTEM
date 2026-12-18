import "server-only";
import { env } from "@/lib/env";
import { adminDb } from "@/lib/supabase/admin";
import { renderEmail, sendEmail } from "@/lib/integrations/email";
import { repoUrl } from "@/lib/integrations/github";
import { SIZE_LABELS } from "./labels";
import { formatTicketNumber } from "./state";
import type { Ticket } from "./repo";

// Emails to association users:
//   #1 ticket_needs_approval      → every active admin
//   #2 ticket_done                → the requester (+ the approving admin)
//   (only if needed) ticket_needs_clarification → the requester, ONE question before approval
// Technical failures go ONLY to TECH_ALERT_EMAIL.

async function staffById(userId: string | null) {
  if (!userId) return null;
  const { data } = await adminDb().from("staff_profiles").select("full_name, email, role").eq("user_id", userId).maybeSingle();
  return data as { full_name: string; email: string; role: string } | null;
}

export async function sendNeedsApprovalEmail(ticket: Ticket) {
  const { data: admins } = await adminDb()
    .from("staff_profiles")
    .select("full_name, email")
    .eq("role", "admin")
    .eq("active", true);
  const requester = await staffById(ticket.requester_id);
  const excerpt = ticket.description.length > 300 ? ticket.description.slice(0, 300) + "…" : ticket.description;
  const email = await renderEmail(
    "ticket_needs_approval",
    {
      ticket_number: formatTicketNumber(ticket.number),
      requester_name: requester?.full_name ?? "",
      request_excerpt: excerpt,
      ai_summary: ticket.ai_summary_ar ?? "",
      size_label: ticket.size ? SIZE_LABELS[ticket.size] : "",
    },
    { label: "افتح الطلب", url: `${env.appBaseUrl()}/app/tickets/${ticket.id}` },
  );
  await Promise.all(
    (admins ?? []).map((a) =>
      sendEmail({ to: { email: a.email, name: a.full_name }, ...email, templateKey: "ticket_needs_approval" }),
    ),
  );
}

/** Asks the requester our one question (in-app too). Not an approval email: it goes to the requester only. */
export async function sendClarificationEmail(ticket: Ticket) {
  const requester = await staffById(ticket.requester_id);
  if (!requester || !ticket.clarification_question_ar) return;
  const email = await renderEmail(
    "ticket_needs_clarification",
    {
      ticket_number: formatTicketNumber(ticket.number),
      requester_name: requester.full_name,
      question: ticket.clarification_question_ar,
    },
    { label: "أجب على السؤال", url: `${env.appBaseUrl()}/app/tickets/${ticket.id}` },
  );
  await sendEmail({ to: { email: requester.email, name: requester.full_name }, ...email, templateKey: "ticket_needs_clarification" });
}

export async function sendDoneEmail(ticket: Ticket) {
  const requester = await staffById(ticket.requester_id);
  if (!requester) return;
  const email = await renderEmail(
    "ticket_done",
    {
      ticket_number: formatTicketNumber(ticket.number),
      requester_name: requester.full_name,
      done_summary: ticket.done_summary_ar ?? ticket.ai_summary_ar ?? "",
    },
    { label: "فتح المنصة", url: `${env.appBaseUrl()}/app` },
  );
  // The "cc" to the approver is a separate send, so each recipient gets their own email and email_log row.
  const recipients = [{ email: requester.email, name: requester.full_name }];
  const approver = await staffById(ticket.approved_by);
  if (approver && approver.email !== requester.email) recipients.push({ email: approver.email, name: approver.full_name });
  await Promise.all(recipients.map((to) => sendEmail({ to, ...email, templateKey: "ticket_done" })));
}

export async function sendTechAlert(ticket: Ticket, problem: string, details?: string, extraLinks: string[] = []) {
  const to = env.techAlertEmail();
  const base = repoUrl();
  const links = [
    `${env.appBaseUrl()}/app/tickets/${ticket.id}`,
    ticket.github_issue_url,
    ticket.pr_url,
    base && ticket.pr_head_sha ? `${base}/actions?query=${encodeURIComponent(`branch:${ticket.pr_head_sha}`)}` : null,
    base ? `${base}/actions` : null,
    ...extraLinks,
  ].filter(Boolean) as string[];
  console.error(`[tech-alert] ${formatTicketNumber(ticket.number)} ${problem} ${details ?? ""}`);
  if (!to) return; // still visible in the server log and the ticket timeline
  const email = await renderEmail("tech_alert", {
    ticket_number: formatTicketNumber(ticket.number),
    problem,
    status: ticket.status,
    links: links.join("\n"),
    details: details ?? "",
  });
  await sendEmail({ to: { email: to, name: "Madar tech" }, ...email, templateKey: "tech_alert" });
}
