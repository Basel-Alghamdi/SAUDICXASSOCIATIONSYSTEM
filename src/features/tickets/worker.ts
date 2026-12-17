import "server-only";
import { isSupabaseConfigured } from "@/lib/env";
import { tick } from "./pipeline";
import { proceedAfterApproval, triageTicket } from "./service";

const INTERVAL_MS = 15_000;

export const runTick = () => tick({ triage: triageTicket, proceed: proceedAfterApproval });

/**
 * Starts the in-process worker that drives tickets forward (queue, CI, deploy checks, rollback).
 * State lives in the database, so a restart (e.g. our own deploy) just resumes where it left off.
 */
export function startWorker(): void {
  const g = globalThis as { __madarWorker?: NodeJS.Timeout };
  if (g.__madarWorker || !isSupabaseConfigured()) return;
  g.__madarWorker = setInterval(() => void runTick(), INTERVAL_MS);
  g.__madarWorker.unref?.();
  setTimeout(() => void runTick(), 5_000);
  console.info("[worker] ticket worker started");
}
