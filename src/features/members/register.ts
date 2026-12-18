// Pure helpers for the members register (no I/O; unit-tested).

export type RegisterStatus = "active" | "expiring" | "expired" | "pending";

export const REGISTER_STATUS: Record<RegisterStatus, { label: string; tone: "green" | "amber" | "slate" | "blue" }> = {
  active: { label: "سارية", tone: "green" },
  expiring: { label: "تنتهي قريباً", tone: "amber" },
  expired: { label: "منتهية", tone: "slate" },
  pending: { label: "بانتظار التفعيل", tone: "blue" },
};

export const isRegisterStatus = (s: string | undefined): s is RegisterStatus =>
  s === "active" || s === "expiring" || s === "expired" || s === "pending";

/** Makes free text safe for a PostgREST `or=(…ilike…)` filter: no commas, parentheses, wildcards. */
export function sanitizeSearch(q: string | undefined): string {
  return (q ?? "")
    .replace(/[,()%_*\\:."']/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
}

/** PostgREST `or` expression searching name, email, phone and membership number. */
export function searchFilter(q: string): string | null {
  const s = sanitizeSearch(q);
  if (!s) return null;
  return ["holder_name", "holder_email", "holder_phone", "membership_number", "city"].map((c) => `${c}.ilike.*${s}*`).join(",");
}

/** Whole days from `today` (YYYY-MM-DD) to `date` (YYYY-MM-DD); negative if in the past. */
export function daysBetween(today: string, date: string): number {
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000);
}

export function daysLeftLabel(days: number): string {
  if (days < 0) return `انتهت منذ ${-days} يوم`;
  if (days === 0) return "تنتهي اليوم";
  return `متبقٍ ${days} يوم`;
}

/** How the members page lists the register: the table (default) or a read-only Kanban board by status. */
export type MembersView = "table" | "kanban";

export const membersView = (v: string | undefined): MembersView => (v === "kanban" ? "kanban" : "table");

/** Kanban columns, in reading order; a status tab narrows the board to that one column. */
export const KANBAN_STATUSES: RegisterStatus[] = ["active", "expiring", "expired", "pending"];

export const kanbanColumns = (status: RegisterStatus | undefined): RegisterStatus[] =>
  status ? [status] : KANBAN_STATUSES;
