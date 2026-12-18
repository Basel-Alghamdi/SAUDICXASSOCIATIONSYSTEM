export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.MADAR_DISABLE_WORKER !== "1") {
    const { startWorker } = await import("./features/tickets/worker");
    startWorker();
    const { startPlatformJobs } = await import("./features/jobs/register");
    startPlatformJobs();
  }
}
