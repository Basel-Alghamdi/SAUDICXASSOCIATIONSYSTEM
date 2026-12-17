import { after } from "next/server";
import { verify } from "@octokit/webhooks-methods";
import { env } from "@/lib/env";
import { adminDb } from "@/lib/supabase/admin";
import { logAction } from "@/lib/audit";
import { AI_DEVELOPER_WORKFLOW_NAME, CI_WORKFLOW_NAME, failedJobsSummary, findOpenPullRequest, lastClaudeComment } from "@/lib/integrations/github";
import { extractClosingIssue, extractIssueFromBranch, extractTicketId, extractTicketNumber } from "@/lib/integrations/githubParse";
import { addEvent, findTicketBy, getTicket, transition, type Ticket } from "@/features/tickets/repo";
import { failTicket, onCiResult, onPullRequest, tryMerge } from "@/features/tickets/pipeline";

export const dynamic = "force-dynamic";

/* eslint-disable @typescript-eslint/no-explicit-any -- GitHub payloads are large; we read a few fields defensively. */

export async function POST(request: Request) {
  const secret = env.githubWebhookSecret();
  if (!secret) return Response.json({ error: "webhook secret not configured" }, { status: 503 });

  const payload = await request.text();
  const signature = request.headers.get("x-hub-signature-256") ?? "";
  const event = request.headers.get("x-github-event") ?? "";
  const delivery = request.headers.get("x-github-delivery") ?? "";
  if (!signature || !(await verify(secret, payload, signature).catch(() => false))) {
    return Response.json({ error: "bad signature" }, { status: 401 });
  }
  if (event === "ping") return Response.json({ ok: true, pong: true });

  // Idempotency: each delivery is processed once.
  if (delivery) {
    const { error } = await adminDb().from("webhook_deliveries").insert({ delivery_id: delivery, event });
    if (error?.code === "23505") return Response.json({ ok: true, duplicate: true });
    if (error) console.error("[webhook] delivery insert failed", error.message);
  }

  let body: any;
  try {
    body = JSON.parse(payload);
  } catch {
    return Response.json({ error: "bad json" }, { status: 400 });
  }

  after(async () => {
    try {
      await handle(event, body);
    } catch (e) {
      console.error(`[webhook] ${event} failed:`, e instanceof Error ? e.message : e);
    }
  });
  return Response.json({ ok: true });
}

async function ticketForPr(pr: any): Promise<Ticket | null> {
  const byMarker = extractTicketId(pr?.body);
  if (byMarker) return getTicket(byMarker);
  const issue = extractClosingIssue(pr?.body) ?? extractIssueFromBranch(pr?.head?.ref);
  if (issue) {
    const t = await findTicketBy("github_issue_number", issue);
    if (t) return t;
  }
  return pr?.number ? findTicketBy("pr_number", pr.number) : null;
}

async function record(ticket: Ticket, event: string, action: string, data: unknown) {
  await logAction({ actorType: "github", action: `github.${event}.${action}`, entity: "tickets", entityId: ticket.id, after: data });
}

async function handle(event: string, body: any) {
  switch (event) {
    case "issue_comment": {
      if (body.action !== "created") return;
      const number = body.issue?.number;
      const ticket = (await findTicketBy("github_issue_number", number)) ?? (await findTicketBy("pr_number", number));
      if (!ticket) return;
      const login: string = body.comment?.user?.login ?? "";
      const isClaude = /claude/i.test(login) || body.comment?.user?.type === "Bot";
      if (isClaude && ticket.status === "building") {
        const { count } = await adminDb()
          .from("ticket_events")
          .select("id", { count: "exact", head: true })
          .eq("ticket_id", ticket.id)
          .eq("type", "build_started");
        if (!count) await addEvent(ticket.id, "build_started", "github", "بدأ التنفيذ", { comment: body.comment?.html_url });
      }
      await record(ticket, event, body.action, { by: login, url: body.comment?.html_url });
      return;
    }

    case "pull_request": {
      const pr = body.pull_request;
      if (!pr) return;
      const revertOf = await findTicketBy("revert_pr_number", pr.number);
      if (revertOf) return; // the worker drives revert PRs
      const ticket = await ticketForPr(pr);
      if (!ticket) return;
      await record(ticket, event, body.action, { pr: pr.number, sha: pr.head?.sha, merged: pr.merged });

      if (["opened", "reopened", "synchronize", "edited", "ready_for_review"].includes(body.action)) {
        await onPullRequest(ticket, { number: pr.number, url: pr.html_url, nodeId: pr.node_id, headSha: pr.head.sha });
      } else if (body.action === "closed") {
        if (pr.merged && ticket.status === "pr_open") {
          // Merged by a human (e.g. the code owner) instead of by us.
          const merging = await transition(ticket, "merging", { actorType: "github", messageAr: "تم الدمج يدوياً" });
          if (merging)
            await transition(merging, "deploying", {
              actorType: "github",
              messageAr: "جاري النشر",
              patch: { merge_commit_sha: pr.merge_commit_sha, deploy_started_at: new Date().toISOString() },
            });
        } else if (!pr.merged && (ticket.status === "pr_open" || ticket.status === "building")) {
          await failTicket(ticket, "PR was closed without merging", pr.html_url);
        }
      }
      return;
    }

    case "workflow_run": {
      const run = body.workflow_run;
      if (body.action !== "completed") return;
      if (run?.name === AI_DEVELOPER_WORKFLOW_NAME) return onAiDeveloperFinished(run);
      if (run?.name !== CI_WORKFLOW_NAME) return;
      const ticket = await findTicketBy("pr_head_sha", run.head_sha);
      if (!ticket) return;
      const ok = run.conclusion === "success";
      const summary = ok ? "CI passed" : await failedJobsSummary(run.id, run.conclusion);
      await record(ticket, event, run.conclusion, { run: run.html_url, sha: run.head_sha });
      await onCiResult(ticket, run.head_sha, ok ? "success" : "failure", summary);
      return;
    }

    case "pull_request_review": {
      if (body.action !== "submitted" || body.review?.state !== "approved") return;
      const ticket = await ticketForPr(body.pull_request);
      if (!ticket) return;
      await addEvent(ticket.id, "review_approved", "github", "تمت المراجعة الفنية", { by: body.review?.user?.login });
      await tryMerge(ticket);
      return;
    }

    case "check_suite":
    case "issues":
    default:
      return; // subscribed for visibility; CI decisions come from workflow_run
  }
}

/**
 * The AI developer's run for an issue finished. If the ticket is still "building" and no PR exists,
 * Claude declined or gave up: fail now (with its explanation) instead of waiting for the timeout.
 */
async function onAiDeveloperFinished(run: any) {
  if (run.event !== "issues" || run.conclusion === "skipped" || run.conclusion === "cancelled") return;
  const number = extractTicketNumber(run.display_title);
  if (!number) return;
  const { data } = await adminDb().from("tickets").select("*").eq("number", number).maybeSingle();
  const ticket = data as Ticket | null;
  if (!ticket || ticket.status !== "building" || !ticket.github_issue_number) return;
  if (await findOpenPullRequest(ticket.id, ticket.github_issue_number)) return; // the PR webhook handles it
  const explanation = (await lastClaudeComment(ticket.github_issue_number).catch(() => null)) ?? "";
  await record(ticket, "workflow_run", `ai_developer_${run.conclusion}`, { run: run.html_url });
  await failTicket(
    ticket,
    run.conclusion === "success" ? "AI developer finished without opening a PR (declined)" : `AI developer run ${run.conclusion}`,
    `${explanation.slice(0, 1500)}\n\n${run.html_url}`,
  );
}
