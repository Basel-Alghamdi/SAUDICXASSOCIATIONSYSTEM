// Pure helpers for mapping GitHub payloads to tickets (no I/O; unit-tested).

export const ticketMarker = (ticketId: string) => `<!-- madar-ticket:${ticketId} -->`;
const MARKER_RE = /<!--\s*madar-ticket:([0-9a-f-]{36})\s*-->/i;
export const extractTicketId = (body: string | null | undefined) => body?.match(MARKER_RE)?.[1] ?? null;

/** Issue number from "Closes #12" / "Fixes #12" / "Resolves #12" in a PR body. */
export function extractClosingIssue(body: string | null | undefined): number | null {
  const m = body?.match(/\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s+#(\d+)/i);
  return m ? Number(m[1]) : null;
}

/** Issue number from a branch name like claude/issue-12-20261217 or issue-12. */
export function extractIssueFromBranch(ref: string | null | undefined): number | null {
  const m = ref?.match(/issue[-_/](\d+)/i);
  return m ? Number(m[1]) : null;
}

/** The «## ملخص للمستخدم» section of a PR body (plain-Arabic "what changed"). */
export function extractUserSummary(body: string | null | undefined): string | null {
  if (!body) return null;
  const m = body.match(/##\s*ملخص للمستخدم\s*\n([\s\S]*?)(?:\n##\s|\n<!--|$)/);
  // Stop at tool attribution / separators that are not meant for the user.
  const lines: string[] = [];
  for (const line of (m?.[1] ?? "").split("\n")) {
    if (/^\s*(---|🤖|generated with|co-authored-by)/i.test(line)) break;
    lines.push(line);
  }
  const text = lines.join("\n").trim();
  return text ? text.replace(/\s+\n/g, "\n").slice(0, 600) : null;
}

/** Ticket number from an issue/run title like "[T-0007] short title". */
export function extractTicketNumber(title: string | null | undefined): number | null {
  const m = title?.match(/\[T-(\d{1,7})\]/);
  return m ? Number(m[1]) : null;
}
