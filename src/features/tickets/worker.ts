import "server-only";
import { env, isSupabaseConfigured } from "@/lib/env";
import { tick } from "./pipeline";
import { proceedAfterApproval, triageTicket } from "./service";

const INTERVAL_MS = 15_000;

export const runTick = async () => {
  await tick({ triage: triageTicket, proceed: proceedAfterApproval });
  // Daily membership renewal reminders (once a day after 09:00 Riyadh).
  const { maybeRunDailyReminders } = await import("@/features/membership/service");
  await maybeRunDailyReminders().catch((e) => console.error("[worker] reminders failed:", e instanceof Error ? e.message : e));
};

/**
 * Starts the in-process worker that drives tickets forward (queue, CI, deploy checks, rollback).
 * State lives in the database, so a restart (e.g. our own deploy) just resumes where it left off.
 */
export function shouldRunWorker(appBaseUrl: string, productionUrl: string | undefined): boolean {
  // Only the production instance drives tickets. A laptop pointed at the same database must not
  // (it would confirm production deploys it cannot see). Without PRODUCTION_URL it's a pure local demo.
  return !productionUrl || appBaseUrl.replace(/\/$/, "") === productionUrl.replace(/\/$/, "");
}

export function startWorker(): void {
  const g = globalThis as { __madarWorker?: NodeJS.Timeout };
  if (g.__madarWorker || !isSupabaseConfigured()) return;
  if (!shouldRunWorker(env.appBaseUrl(), env.productionUrl())) {
    console.info("[worker] not started: this instance is not PRODUCTION_URL");
    return;
  }
  g.__madarWorker = setInterval(() => void runTick(), INTERVAL_MS);
  g.__madarWorker.unref?.();
  setTimeout(() => void runTick(), 5_000);
  console.info("[worker] ticket worker started");
}
