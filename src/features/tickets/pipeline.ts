import "server-only";
import { adminDb } from "@/lib/supabase/admin";
import { env } from "@/lib/env";
import { createSnapshot } from "@/lib/snapshot";
import {
  closeIssue,
  closePullRequest,
  commentOnIssue,
  containsCommit,
  lastClaudeComment,
  createIssue,
  extractUserSummary,
  findOpenPullRequest,
  getCiStatus,
  getPullRequest,
  getReviewDecision,
  isGithubLive,
  revertPullRequest,
  squashMerge,
} from "@/lib/integrations/github";
import { buildIssue } from "./issueBody";
import { ACTIVE_CODE_STATUSES, canTransition, formatTicketNumber, type TicketStatus } from "./state";
import { addEvent, countByStatus, getTicket, listTicketsByStatus, patchTicket, transition, type Ticket } from "./repo";
import { sendDoneEmail, sendNeedsApprovalEmail, sendTechAlert } from "./emails";
import { runTriage } from "./service";

export const MAX_FIX_ATTEMPTS = 5;
export const MAX_REPLANS = 2;
const DEPLOY_TIMEOUT_MS = 15 * 60 * 1000;
const BUILD_TIMEOUT_MS = 60 * 60 * 1000;
const MOCK_STEP_MS = 6_000;

const age = (iso: string | null) => (iso ? Date.now() - new Date(iso).getTime() : Infinity);
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

// ---------------------------------------------------------------------------
// Failure: friendly label for users, alert for the tech team. No dead ends.
// ---------------------------------------------------------------------------
export async function failTicket(ticket: Ticket, problem: string, details?: string): Promise<void> {
  if (!canTransition(ticket.status, "failed")) {
    await addEvent(ticket.id, "error", "system", null, { problem, details });
    await sendTechAlert(ticket, problem, details);
    return;
  }
  const failed = await transition(ticket, "failed", {
    actorType: "system",
    messageAr: "حدثت مشكلة — تم تنبيه الفريق التقني",
    patch: { last_error: `${problem}${details ? `: ${details}` : ""}`.slice(0, 2000) },
    data: { problem, details },
  });
  if (failed) await sendTechAlert(failed, problem, details);
}

// ---------------------------------------------------------------------------
// Build: create the GitHub issue that the AI developer implements
// ---------------------------------------------------------------------------
async function signedScreenshotUrls(paths: string[]): Promise<string[]> {
  if (!paths.length) return [];
  const { data } = await adminDb().storage.from("ticket-attachments").createSignedUrls(paths, 7 * 24 * 3600);
  return (data ?? []).map((d) => d.signedUrl).filter(Boolean) as string[];
}

async function openIssue(ticket: Ticket): Promise<{ number: number; url: string }> {
  const issue = buildIssue({
    ticketId: ticket.id,
    number: ticket.number,
    title: ticket.title,
    description: ticket.clarification_answer
      ? `${ticket.description}\n\nسؤال التوضيح: ${ticket.clarification_question_ar ?? ""}\nالجواب: ${ticket.clarification_answer}`
      : ticket.description,
    size: ticket.size === "sensitive" ? "sensitive" : "small",
    plan: ticket.ai_plan,
    aiSummaryAr: ticket.ai_summary_ar,
    screenshotUrls: await signedScreenshotUrls(ticket.attachments ?? []),
  });
  return createIssue(issue);
}

export async function startBuild(ticket: Ticket): Promise<void> {
  if (ticket.status !== "approved" && ticket.status !== "queued") return;
  if (!isGithubLive()) {
    await transition(ticket, "building", { actorType: "system", messageAr: "بدأ التنفيذ (وضع تجريبي)", data: { mocked: true } });
    return;
  }
  try {
    const created = await openIssue(ticket);
    await transition(ticket, "building", {
      actorType: "github",
      messageAr: "تم إرسال الطلب للمطوّر الآلي",
      patch: { github_issue_number: created.number, github_issue_url: created.url },
      data: { issue: created.number },
    });
  } catch (e) {
    await failTicket(ticket, "Could not create the GitHub issue", errMsg(e));
  }
}

/** Closes the ticket's open PR and issue on GitHub (best effort). */
export async function closeGithubArtifacts(ticket: Ticket, note: string): Promise<void> {
  if (!isGithubLive()) return;
  try {
    if (ticket.pr_number) await closePullRequest(ticket.pr_number, note);
    if (ticket.github_issue_number) await closeIssue(ticket.github_issue_number, note);
  } catch (e) {
    console.error("[pipeline] could not close GitHub artifacts:", errMsg(e));
  }
}

/**
 * After approval the AI developer must deliver. When it declines or gets stuck, re-triage with its
 * reason (expanding the plan, e.g. to build a missing prerequisite) and run again. A new approval is
 * needed only if the change became sensitive. The requester keeps seeing «جاري التنفيذ».
 */
export async function replanTicket(ticket: Ticket, reason: string): Promise<void> {
  if (!["building", "pr_open", "failed"].includes(ticket.status)) return;
  if (ticket.replan_count >= MAX_REPLANS) {
    return failTicket(ticket, `Re-planning limit reached (${MAX_REPLANS})`, reason);
  }
  const rp = await transition(ticket, "replanning", {
    actorType: "system",
    messageAr: "المطوّر الآلي احتاج خطة أوسع — نعيد التخطيط تلقائياً",
    patch: { replan_count: ticket.replan_count + 1, last_error: reason.slice(0, 2000) },
    data: { reason: reason.slice(0, 2000) },
  });
  if (!rp) return;
  await closeGithubArtifacts(ticket, `Superseded by a new plan (Madar re-planning).\n\nReason: ${reason.slice(0, 500)}`);

  const t = await runTriage(rp, { allowClarify: false, replan: { previousPlan: rp.ai_plan, reason } });
  if (t.decision === "decline" || t.source === "fallback") {
    return failTicket(rp, `Re-planning could not produce a plan (${t.decision}/${t.source})`, `${t.decline_reason_ar ?? ""}\n${reason}`);
  }
  const size = t.size === "settings" ? "small" : t.size;
  const reset = {
    ai_plan: { ...t.plan, raised_because: t.raised_because, source: t.source },
    ai_summary_ar: t.ai_summary_ar,
    size,
    settings_change: null,
    fix_attempts: 0,
    github_issue_number: null,
    github_issue_url: null,
    pr_number: null,
    pr_url: null,
    pr_node_id: null,
    pr_head_sha: null,
    checks_status: null,
    checks_sha: null,
  };

  if (size === "sensitive" && rp.size !== "sensitive") {
    const back = await transition(rp, "awaiting_approval", {
      actorType: "ai",
      messageAr: "الخطة الجديدة أصبحت تغييراً حساساً — تحتاج اعتماداً جديداً",
      patch: { ...reset, approved_by: null, approved_at: null },
    });
    if (back) await sendNeedsApprovalEmail(back);
    return;
  }

  const building = await transition(rp, "building", {
    actorType: "ai",
    messageAr: "خطة جديدة — أُعيد الإرسال للمطوّر الآلي",
    patch: reset,
  });
  if (!building || !isGithubLive()) return;
  try {
    const created = await openIssue(building);
    await patchTicket(building.id, { github_issue_number: created.number, github_issue_url: created.url });
    await addEvent(building.id, "issue_opened", "github", null, { issue: created.number });
  } catch (e) {
    await failTicket(building, "Could not create the GitHub issue after re-planning", errMsg(e));
  }
}

/** The AI developer's run for an issue ended without a PR: re-plan with its explanation. */
export async function onAiDeveloperFinishedWithoutPr(ticket: Ticket, runUrl: string, conclusion: string): Promise<void> {
  if (ticket.status !== "building" || !ticket.github_issue_number) return;
  const explanation = (await lastClaudeComment(ticket.github_issue_number).catch(() => null)) ?? "";
  await replanTicket(ticket, `AI developer run ${conclusion} without opening a PR (${runUrl}). Its explanation:\n${explanation.slice(0, 1500)}`);
}

/** Starts queued tickets while there are free build slots. */
export async function drainQueue(): Promise<void> {
  const queued = await listTicketsByStatus(["queued"]);
  for (const t of queued) {
    const active = await countByStatus([...ACTIVE_CODE_STATUSES]);
    if (active >= env.maxActiveCodeTickets()) return;
    await startBuild(t);
  }
}

// ---------------------------------------------------------------------------
// PR + CI
// ---------------------------------------------------------------------------
export async function onPullRequest(ticket: Ticket, pr: { number: number; url: string; nodeId: string; headSha: string }) {
  if (ticket.status === "building") {
    await transition(ticket, "pr_open", {
      actorType: "github",
      messageAr: "جاهز للفحص الآلي",
      patch: { pr_number: pr.number, pr_url: pr.url, pr_node_id: pr.nodeId, pr_head_sha: pr.headSha, checks_status: "pending" },
      data: { pr: pr.number },
    });
  } else if (ticket.status === "pr_open" && ticket.pr_head_sha !== pr.headSha) {
    await patchTicket(ticket.id, { pr_head_sha: pr.headSha, checks_status: "pending" });
    await addEvent(ticket.id, "pr_updated", "github", "تم تحديث التعديل", { sha: pr.headSha });
  }
}

export async function onCiResult(ticket: Ticket, sha: string, status: "pending" | "success" | "failure", summary: string) {
  if (ticket.status !== "pr_open" || ticket.pr_head_sha !== sha) return;
  if (ticket.checks_sha === sha && ticket.checks_status === status && status !== "success") return; // already handled
  await patchTicket(ticket.id, { checks_status: status, checks_sha: sha });
  if (status === "pending") return;

  if (status === "failure") {
    if (ticket.checks_sha === sha && ticket.checks_status === "failure") return;
    if (ticket.fix_attempts < MAX_FIX_ATTEMPTS && ticket.pr_number) {
      await patchTicket(ticket.id, { fix_attempts: ticket.fix_attempts + 1 });
      await commentOnIssue(ticket.pr_number, `@claude CI failed: ${summary}. Please fix it on this branch, following CLAUDE.md.`);
      await addEvent(ticket.id, "ci_failed_retry", "system", "الفحص الآلي فشل — طلبنا إصلاحاً تلقائياً", {
        attempt: ticket.fix_attempts + 1,
        summary,
      });
    } else {
      await replanTicket({ ...ticket, checks_status: status }, `CI kept failing after ${MAX_FIX_ATTEMPTS} automatic fix attempts: ${summary}`);
    }
    return;
  }
  await addEvent(ticket.id, "ci_passed", "github", "نجح الفحص الآلي", { sha });
  await tryMerge({ ...ticket, checks_status: "success", checks_sha: sha });
}

/** Snapshot, then squash-merge. Sensitive tickets wait for the code owner's approval. */
export async function tryMerge(ticket: Ticket): Promise<void> {
  if (ticket.status !== "pr_open" || ticket.checks_status !== "success") return;
  if (isGithubLive()) {
    if (!ticket.pr_number) return;
    const pr = await getPullRequest(ticket.pr_number);
    if (pr.state !== "open" || pr.headSha !== ticket.pr_head_sha) return;
    if (pr.mergeable === null) return; // GitHub still computing; next tick retries
    if (pr.mergeable === false) {
      return failTicket(ticket, "PR is not mergeable (conflicts)", pr.url);
    }
    if (ticket.size === "sensitive") {
      const decision = await getReviewDecision(ticket.pr_number);
      if (decision !== "APPROVED") {
        if (ticket.last_error !== "awaiting_code_owner_review") {
          await patchTicket(ticket.id, { last_error: "awaiting_code_owner_review" });
          await addEvent(ticket.id, "awaiting_review", "system", "تغيير حساس — بانتظار المراجعة الفنية", { decision });
        }
        return;
      }
    }
  }

  const merging = await transition(ticket, "merging", { actorType: "system", messageAr: "جاري الدمج" });
  if (!merging) return;
  const n = formatTicketNumber(ticket.number);
  try {
    await createSnapshot(ticket.id, n);
  } catch (e) {
    return failTicket(merging, "Snapshot before merge failed — did not merge", errMsg(e));
  }

  if (!isGithubLive()) {
    await transition(merging, "deploying", {
      actorType: "system",
      messageAr: "جاري النشر (وضع تجريبي)",
      patch: { merge_commit_sha: "mock", deploy_started_at: new Date().toISOString(), last_error: null },
    });
    return;
  }

  const result = await squashMerge(ticket.pr_number!, ticket.pr_head_sha!, `[${n}] ${ticket.title} (#${ticket.pr_number})`);
  if (!result.merged) return failTicket(merging, "Merge failed", result.reason);
  await transition(merging, "deploying", {
    actorType: "github",
    messageAr: "تم الدمج — جاري النشر",
    patch: { merge_commit_sha: result.sha, deploy_started_at: new Date().toISOString(), last_error: null },
    data: { sha: result.sha },
  });
}

// ---------------------------------------------------------------------------
// Deploy confirmation + health check + automatic rollback
// ---------------------------------------------------------------------------
async function productionSha(): Promise<string | null> {
  const url = env.productionUrl();
  if (!url) return null;
  try {
    const res = await fetch(`${url}/api/version`, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return null;
    return ((await res.json()) as { sha?: string }).sha ?? null;
  } catch {
    return null;
  }
}

const shaMatches = (live: string | null, expected: string | null) =>
  Boolean(live && expected && (live === expected || live.startsWith(expected) || expected.startsWith(live)));

/** Production runs `expected` or a later main commit that includes it (other tickets may have merged since). */
async function isDeployed(live: string | null, expected: string | null): Promise<boolean> {
  if (shaMatches(live, expected)) return true;
  if (!live || !expected || live === "dev" || !isGithubLive()) return false;
  try {
    return await containsCommit(live, expected);
  } catch {
    return false;
  }
}

export async function isProductionHealthy(): Promise<boolean> {
  const url = env.productionUrl();
  if (!url) return true;
  for (let i = 0; i < 3; i++) {
    if (i) await new Promise((r) => setTimeout(r, 3000));
    try {
      const res = await fetch(`${url}/api/health`, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean };
      if (!res.ok || body.ok !== true) return false;
    } catch {
      return false;
    }
  }
  return true;
}

async function completeTicket(ticket: Ticket): Promise<void> {
  let summary = ticket.ai_summary_ar;
  if (isGithubLive() && ticket.pr_number) {
    try {
      summary = extractUserSummary((await getPullRequest(ticket.pr_number)).body) ?? summary;
    } catch {
      /* keep AI summary */
    }
  }
  const done = await transition(ticket, "done", {
    actorType: "system",
    messageAr: "تم النشر بنجاح",
    patch: { deployed_at: new Date().toISOString(), done_summary_ar: summary },
  });
  if (done) await sendDoneEmail(done);
}

export async function checkDeploy(ticket: Ticket): Promise<void> {
  if (ticket.status !== "deploying") return;
  const live = env.productionUrl() && ticket.merge_commit_sha !== "mock";
  if (live) {
    const sha = await productionSha();
    if (!(await isDeployed(sha, ticket.merge_commit_sha))) {
      if (age(ticket.deploy_started_at) > DEPLOY_TIMEOUT_MS) {
        await failTicket(ticket, "Deploy not confirmed within 15 minutes", `production sha=${sha}, expected=${ticket.merge_commit_sha}`);
      }
      return;
    }
  } else if (age(ticket.deploy_started_at) < MOCK_STEP_MS) {
    return;
  }

  if (await isProductionHealthy()) return completeTicket(ticket);
  await startRollback(ticket, { actorType: "system", reason: "Health check failed after deploy" });
}

export async function startRollback(
  ticket: Ticket,
  opts: { actorType: "system" | "user"; actorId?: string; reason: string },
): Promise<{ ok: boolean; message: string }> {
  if (!canTransition(ticket.status, "rolling_back") || !ticket.merge_commit_sha) {
    return { ok: false, message: "لا يمكن التراجع عن هذا الطلب في حالته الحالية." };
  }
  if (!isGithubLive() || ticket.merge_commit_sha === "mock") {
    const rb = await transition(ticket, "rolling_back", { actorType: opts.actorType, actorId: opts.actorId, messageAr: "جاري التراجع (وضع تجريبي)" });
    if (rb) {
      const done = await transition(rb, "rolled_back", { actorType: "system", messageAr: "تم التراجع" });
      if (done) await sendTechAlert(done, `Rolled back: ${opts.reason}`);
    }
    return { ok: true, message: "تم التراجع." };
  }
  if (!ticket.pr_node_id) return { ok: false, message: "لا توجد معلومات كافية للتراجع." };
  try {
    const n = formatTicketNumber(ticket.number);
    const revert = await revertPullRequest(
      ticket.pr_node_id,
      `Revert [${n}] ${ticket.title}`,
      `Automatic rollback for ${n}: ${opts.reason}\n\n<!-- madar-ticket:${ticket.id} -->`,
    );
    const rb = await transition(ticket, "rolling_back", {
      actorType: opts.actorType,
      actorId: opts.actorId,
      messageAr: "جاري التراجع عن التغيير",
      patch: { revert_pr_number: revert.number, last_error: opts.reason },
      data: { revert_pr: revert.number, reason: opts.reason },
    });
    if (rb) await sendTechAlert(rb, `Rollback started: ${opts.reason}`, undefined, [revert.url]);
    return { ok: true, message: "بدأ التراجع عن التغيير." };
  } catch (e) {
    await failTicket(ticket, `Rollback could not start (${opts.reason})`, errMsg(e));
    return { ok: false, message: "تعذّر بدء التراجع، تم تنبيه الفريق التقني." };
  }
}

export async function checkRollback(ticket: Ticket): Promise<void> {
  if (ticket.status !== "rolling_back" || !ticket.revert_pr_number || !isGithubLive()) return;
  if (!ticket.revert_merge_sha) {
    const pr = await getPullRequest(ticket.revert_pr_number);
    if (pr.merged && pr.mergeCommitSha) {
      await patchTicket(ticket.id, { revert_merge_sha: pr.mergeCommitSha });
      return;
    }
    if (pr.state === "closed") return failTicket(ticket, "Revert PR was closed without merging", pr.url);
    const ci = await getCiStatus(pr.headSha);
    if (ci.status === "failure") return failTicket(ticket, "CI failed on the revert PR", ci.summary);
    if (ci.status !== "success" || pr.mergeable === null) return;
    const merged = await squashMerge(pr.number, pr.headSha, `Revert ${formatTicketNumber(ticket.number)} (#${pr.number})`);
    if (merged.merged) await patchTicket(ticket.id, { revert_merge_sha: merged.sha });
    else if (age(ticket.updated_at) > DEPLOY_TIMEOUT_MS) await failTicket(ticket, "Could not merge the revert PR", merged.reason);
    return;
  }
  const sha = await productionSha();
  if (!env.productionUrl() || (await isDeployed(sha, ticket.revert_merge_sha))) {
    const done = await transition(ticket, "rolled_back", { actorType: "system", messageAr: "تم التراجع عن التغيير" });
    if (done) await sendTechAlert(done, "Rollback deployed — production is back to the previous version");
  }
}

// ---------------------------------------------------------------------------
// Worker tick: drives every in-flight ticket forward. Idempotent; safe to run often.
// ---------------------------------------------------------------------------
async function stepTicket(t: Ticket, triage: (id: string) => Promise<void>, proceed: (id: string) => Promise<void>) {
  switch (t.status as TicketStatus) {
    case "submitted":
      if (age(t.created_at) > 60_000) await triage(t.id); // triage was lost (e.g. restart)
      break;
    case "approved":
      if (age(t.updated_at) > 30_000) await proceed(t.id);
      break;
    case "building":
      if (!isGithubLive()) {
        if (age(t.updated_at) > MOCK_STEP_MS)
          await transition(t, "pr_open", { actorType: "system", messageAr: "جاهز للفحص الآلي (وضع تجريبي)", patch: { checks_status: "success", checks_sha: "mock", pr_head_sha: "mock" } });
      } else if (t.github_issue_number) {
        const prNumber = await findOpenPullRequest(t.id, t.github_issue_number);
        if (prNumber) {
          const pr = await getPullRequest(prNumber);
          await onPullRequest(t, pr);
        } else if (age(t.updated_at) > BUILD_TIMEOUT_MS) {
          await replanTicket(t, "Stalled: no PR was opened within 60 minutes.");
        }
      }
      break;
    case "pr_open":
      if (!isGithubLive()) {
        if (age(t.updated_at) > MOCK_STEP_MS) await tryMerge(t);
      } else if (t.pr_number) {
        // Refresh the PR in case a webhook was missed (new commits, closed without merge).
        const pr = await getPullRequest(t.pr_number);
        if (pr.state === "closed" && !pr.merged) {
          await replanTicket(t, `The PR was closed without merging: ${pr.url}`);
          break;
        }
        if (pr.headSha !== t.pr_head_sha) {
          await onPullRequest(t, pr);
          break;
        }
        if (t.checks_status === "success" && t.checks_sha === t.pr_head_sha) {
          await tryMerge(t); // e.g. waiting for code-owner review
        } else {
          const ci = await getCiStatus(pr.headSha);
          await onCiResult(t, pr.headSha, ci.status, ci.summary);
        }
      }
      break;
    case "deploying":
      await checkDeploy(t);
      break;
    case "rolling_back":
      await checkRollback(t);
      break;
  }
}

let running = false;
export async function tick(deps: { triage: (id: string) => Promise<void>; proceed: (id: string) => Promise<void> }): Promise<void> {
  if (running) return;
  running = true;
  try {
    const inflight = await listTicketsByStatus(["submitted", "approved", "building", "pr_open", "deploying", "rolling_back"]);
    for (const t of inflight) {
      try {
        const fresh = await getTicket(t.id);
        if (fresh) await stepTicket(fresh, deps.triage, deps.proceed);
      } catch (e) {
        console.error(`[worker] ${formatTicketNumber(t.number)}:`, errMsg(e));
      }
    }
    await drainQueue();
  } catch (e) {
    console.error("[worker] tick failed:", errMsg(e));
  } finally {
    running = false;
  }
}
