import "server-only";
import { registerJob, startJobs } from "./runner";
import { sendDueEventReminders } from "@/features/events/service";
import { riskJob } from "@/features/monitoring/service";
import { campaignsJob } from "@/features/campaigns/service";

/** All platform jobs, registered in one place. */
export function startPlatformJobs() {
  registerJob({ name: "event-reminders", run: () => sendDueEventReminders() });
  registerJob({ name: "member-risk", run: () => riskJob() });
  registerJob({ name: "campaigns", run: () => campaignsJob() });
  startJobs();
}
