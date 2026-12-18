import "server-only";
import { registerJob, startJobs } from "./runner";
import { sendDueEventReminders } from "@/features/events/service";

/** All platform jobs, registered in one place. */
export function startPlatformJobs() {
  registerJob({ name: "event-reminders", run: () => sendDueEventReminders() });
  startJobs();
}
