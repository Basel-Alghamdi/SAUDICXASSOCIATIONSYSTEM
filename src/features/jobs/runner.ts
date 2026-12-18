import "server-only";
import { env, isSupabaseConfigured } from "@/lib/env";
import { shouldRunWorker } from "@/features/tickets/worker";

/**
 * Platform jobs (separate from the tickets worker): event reminders 24 h before, and later scheduled campaigns and
 * risk alerts. Runs every minute on the production instance only, like the tickets worker.
 */
export type Job = { name: string; run: () => Promise<unknown> };

const jobs: Job[] = [];
export function registerJob(job: Job) {
  if (!jobs.some((j) => j.name === job.name)) jobs.push(job);
}

export async function runJobsOnce(): Promise<void> {
  for (const j of jobs) {
    try {
      await j.run();
    } catch (e) {
      console.error(`[jobs] ${j.name} failed`, e instanceof Error ? e.message : e);
    }
  }
}

export function startJobs(): void {
  const g = globalThis as { __madarJobs?: NodeJS.Timeout };
  if (g.__madarJobs || !isSupabaseConfigured()) return;
  if (!shouldRunWorker(env.appBaseUrl(), env.productionUrl())) return;
  let busy = false;
  g.__madarJobs = setInterval(async () => {
    if (busy) return;
    busy = true;
    try {
      await runJobsOnce();
    } finally {
      busy = false;
    }
  }, 60_000);
}
