import "server-only";
import { Octokit } from "octokit";
import { env } from "@/lib/env";

// All GitHub access goes through here. Mock mode (no GITHUB_* env) returns fake data and the
// ticket worker simulates the build pipeline, so the full flow can be demoed without GitHub.

export const isGithubLive = () => Boolean(env.githubBotToken() && env.githubOwner() && env.githubRepo());

let client: Octokit | undefined;
function gh(): { octokit: Octokit; owner: string; repo: string } {
  if (!isGithubLive()) throw new Error("GitHub is not configured");
  client ??= new Octokit({ auth: env.githubBotToken() });
  return { octokit: client, owner: env.githubOwner()!, repo: env.githubRepo()! };
}

import { extractClosingIssue, extractIssueFromBranch, extractTicketId } from "./githubParse";
export { ticketMarker, extractTicketId, extractClosingIssue, extractIssueFromBranch, extractUserSummary } from "./githubParse";

export type PullRequestInfo = {
  number: number;
  url: string;
  nodeId: string;
  headSha: string;
  headRef: string;
  body: string;
  state: "open" | "closed";
  merged: boolean;
  mergeable: boolean | null;
  mergeCommitSha: string | null;
  author: string;
};

export async function createIssue(input: { title: string; body: string; labels: string[] }) {
  if (!isGithubLive()) return { number: 0, url: "", mocked: true as const };
  const { octokit, owner, repo } = gh();
  const { data } = await octokit.rest.issues.create({ owner, repo, ...input });
  return { number: data.number, url: data.html_url, mocked: false as const };
}

export async function commentOnIssue(issueNumber: number, body: string) {
  if (!isGithubLive()) return;
  const { octokit, owner, repo } = gh();
  await octokit.rest.issues.createComment({ owner, repo, issue_number: issueNumber, body });
}

export async function getPullRequest(prNumber: number): Promise<PullRequestInfo> {
  const { octokit, owner, repo } = gh();
  const { data } = await octokit.rest.pulls.get({ owner, repo, pull_number: prNumber });
  return {
    number: data.number,
    url: data.html_url,
    nodeId: data.node_id,
    headSha: data.head.sha,
    headRef: data.head.ref,
    body: data.body ?? "",
    state: data.state as "open" | "closed",
    merged: data.merged,
    mergeable: data.mergeable,
    mergeCommitSha: data.merge_commit_sha,
    author: data.user?.login ?? "",
  };
}

/** Finds an open PR for this ticket by marker, "Closes #N", or branch name. */
export async function findOpenPullRequest(ticketId: string, issueNumber: number): Promise<number | null> {
  const { octokit, owner, repo } = gh();
  const { data } = await octokit.rest.pulls.list({ owner, repo, state: "open", per_page: 50 });
  const pr = data.find(
    (p) =>
      extractTicketId(p.body) === ticketId ||
      extractClosingIssue(p.body) === issueNumber ||
      extractIssueFromBranch(p.head.ref) === issueNumber,
  );
  return pr?.number ?? null;
}

export const CI_WORKFLOW_NAME = "CI";

/** Result of the CI workflow for a commit: pending / success / failure (+ short summary). */
export async function getCiStatus(sha: string): Promise<{ status: "pending" | "success" | "failure"; summary: string; url?: string }> {
  const { octokit, owner, repo } = gh();
  const { data } = await octokit.rest.actions.listWorkflowRunsForRepo({ owner, repo, head_sha: sha, per_page: 20 });
  const runs = data.workflow_runs.filter((r) => r.name === CI_WORKFLOW_NAME);
  if (runs.length === 0) return { status: "pending", summary: "CI has not started" };
  const latest = runs.sort((a, b) => b.run_number - a.run_number)[0];
  if (latest.status !== "completed") return { status: "pending", summary: `CI ${latest.status}`, url: latest.html_url };
  if (latest.conclusion === "success") return { status: "success", summary: "CI passed", url: latest.html_url };
  return { status: "failure", summary: await failedJobsSummary(latest.id, latest.conclusion), url: latest.html_url };
}

export async function failedJobsSummary(runId: number, conclusion: string | null): Promise<string> {
  try {
    const { octokit, owner, repo } = gh();
    const { data } = await octokit.rest.actions.listJobsForWorkflowRun({ owner, repo, run_id: runId });
    const failed = data.jobs.flatMap((j) =>
      (j.steps ?? []).filter((s) => s.conclusion === "failure").map((s) => `${j.name} → ${s.name}`),
    );
    return failed.length ? `failed steps: ${failed.join(", ")}` : `CI concluded: ${conclusion}`;
  } catch {
    return `CI concluded: ${conclusion}`;
  }
}

export type MergeResult = { merged: true; sha: string } | { merged: false; reason: string; needsReview: boolean };

export async function squashMerge(prNumber: number, expectedHeadSha: string, title: string): Promise<MergeResult> {
  const { octokit, owner, repo } = gh();
  try {
    const { data } = await octokit.rest.pulls.merge({
      owner,
      repo,
      pull_number: prNumber,
      sha: expectedHeadSha,
      merge_method: "squash",
      commit_title: title,
    });
    return { merged: true, sha: data.sha };
  } catch (e) {
    const status = (e as { status?: number }).status;
    const message = e instanceof Error ? e.message : String(e);
    // 405: not mergeable (e.g. required code-owner review missing); 409: head moved
    const needsReview = status === 405 && /review/i.test(message);
    return { merged: false, reason: `${status ?? ""} ${message}`.trim(), needsReview };
  }
}

/** Opens a revert PR for a merged PR via GraphQL `revertPullRequest`. */
export async function revertPullRequest(prNodeId: string, title: string, body: string) {
  const { octokit } = gh();
  const res = await octokit.graphql<{
    revertPullRequest: { revertPullRequest: { number: number; url: string; id: string } };
  }>(
    `mutation($id: ID!, $title: String, $body: String) {
      revertPullRequest(input: { pullRequestId: $id, title: $title, body: $body }) {
        revertPullRequest { number url id }
      }
    }`,
    { id: prNodeId, title, body },
  );
  return res.revertPullRequest.revertPullRequest;
}

export function repoUrl(): string | null {
  return isGithubLive() ? `https://github.com/${env.githubOwner()}/${env.githubRepo()}` : null;
}

/** GitHub's review decision for a PR: APPROVED, CHANGES_REQUESTED, REVIEW_REQUIRED, or null (no rule). */
export async function getReviewDecision(prNumber: number): Promise<string | null> {
  const { octokit, owner, repo } = gh();
  const res = await octokit.graphql<{ repository: { pullRequest: { reviewDecision: string | null } } }>(
    `query($owner: String!, $repo: String!, $n: Int!) {
      repository(owner: $owner, name: $repo) { pullRequest(number: $n) { reviewDecision } }
    }`,
    { owner, repo, n: prNumber },
  );
  return res.repository.pullRequest.reviewDecision;
}

export const AI_DEVELOPER_WORKFLOW_NAME = "Madar AI developer";

/** The latest comment by Claude on an issue (its explanation when it declines), or null. */
export async function lastClaudeComment(issueNumber: number): Promise<string | null> {
  const { octokit, owner, repo } = gh();
  const { data } = await octokit.rest.issues.listComments({ owner, repo, issue_number: issueNumber, per_page: 50 });
  const mine = data.filter((c) => /claude/i.test(c.user?.login ?? ""));
  return mine.length ? (mine[mine.length - 1].body ?? null) : null;
}

/** True when `head` is `base` or a later commit that contains it (i.e. base is already deployed). */
export async function containsCommit(head: string, base: string): Promise<boolean> {
  const { octokit, owner, repo } = gh();
  const { data } = await octokit.rest.repos.compareCommitsWithBasehead({ owner, repo, basehead: `${base}...${head}`, per_page: 1 });
  return data.status === "identical" || data.status === "ahead";
}

export async function closeIssue(issueNumber: number, comment?: string) {
  const { octokit, owner, repo } = gh();
  if (comment) await octokit.rest.issues.createComment({ owner, repo, issue_number: issueNumber, body: comment });
  await octokit.rest.issues.update({ owner, repo, issue_number: issueNumber, state: "closed", state_reason: "not_planned" });
}

export async function closePullRequest(prNumber: number, comment?: string) {
  const { octokit, owner, repo } = gh();
  const { data } = await octokit.rest.pulls.get({ owner, repo, pull_number: prNumber });
  if (data.state !== "open") return;
  if (comment) await octokit.rest.issues.createComment({ owner, repo, issue_number: prNumber, body: comment });
  await octokit.rest.pulls.update({ owner, repo, pull_number: prNumber, state: "closed" });
}
