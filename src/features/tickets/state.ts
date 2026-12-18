// Pure ticket state machine. No I/O here, so it is fully unit-tested.

export const TICKET_STATUSES = [
  "submitted",
  "needs_clarification",
  "awaiting_approval",
  "rejected",
  "approved",
  "applying_settings",
  "queued",
  "building",
  "replanning",
  "pr_open",
  "merging",
  "deploying",
  "done",
  "failed",
  "rolling_back",
  "rolled_back",
  "closed",
] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

export const TICKET_SIZES = ["settings", "small", "sensitive"] as const;
export type TicketSize = (typeof TICKET_SIZES)[number];

const TRANSITIONS: Record<TicketStatus, readonly TicketStatus[]> = {
  // Before approval: triage either asks ONE question, declines forbidden requests, or sends to the admin.
  submitted: ["awaiting_approval", "needs_clarification", "rejected", "closed"],
  needs_clarification: ["submitted", "closed"],
  awaiting_approval: ["approved", "rejected", "closed"],
  approved: ["applying_settings", "queued", "building", "failed"],
  applying_settings: ["done", "failed"],
  queued: ["building", "failed", "closed"],
  // After approval the AI developer must deliver: a decline or a stall triggers re-planning.
  building: ["pr_open", "replanning", "failed"],
  replanning: ["building", "awaiting_approval", "failed"],
  pr_open: ["merging", "replanning", "failed"],
  merging: ["deploying", "failed"],
  deploying: ["done", "rolling_back", "failed"],
  done: ["rolling_back"],
  failed: ["queued", "replanning", "rolling_back", "closed"], // tech team can retry, re-plan or close
  rolling_back: ["rolled_back", "failed"],
  rolled_back: ["queued", "closed"],
  rejected: [],
  closed: [],
};

export function canTransition(from: TicketStatus, to: TicketStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export class InvalidTransitionError extends Error {
  constructor(public from: TicketStatus, public to: TicketStatus) {
    super(`Invalid ticket transition: ${from} → ${to}`);
  }
}

export function assertTransition(from: TicketStatus, to: TicketStatus): void {
  if (!canTransition(from, to)) throw new InvalidTransitionError(from, to);
}

/** Statuses that occupy one of the MAX_ACTIVE_CODE_TICKETS build slots. */
export const ACTIVE_CODE_STATUSES: readonly TicketStatus[] = ["building", "pr_open", "merging", "deploying"];

/** Where an approved ticket goes next. */
export function statusAfterApproval(
  size: TicketSize,
  hasSettingsChange: boolean,
  activeCodeTickets: number,
  maxActiveCodeTickets: number,
): "applying_settings" | "building" | "queued" {
  if (size === "settings" && hasSettingsChange) return "applying_settings";
  return activeCodeTickets < maxActiveCodeTickets ? "building" : "queued";
}

export const isTerminal = (s: TicketStatus) => TRANSITIONS[s].length === 0 || s === "done";

/** Statuses an admin may close by hand (team cleanup), with a reason. */
export const CLOSABLE_STATUSES: readonly TicketStatus[] = (Object.keys(TRANSITIONS) as TicketStatus[]).filter((s) =>
  TRANSITIONS[s].includes("closed"),
);

export function formatTicketNumber(n: number): string {
  return `T-${String(n).padStart(4, "0")}`;
}
