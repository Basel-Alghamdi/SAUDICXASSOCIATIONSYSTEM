import "server-only";
import { env } from "@/lib/env";

/** Which integrations run for real and which run in mock mode (missing env vars). */
export function integrationModes() {
  return {
    email: env.brevoApiKey() && env.brevoFromEmail() ? "live" : "mock",
    ai: env.anthropicApiKey() ? "live" : "mock",
    github: env.githubBotToken() && env.githubOwner() && env.githubRepo() ? "live" : "mock",
    deploy: env.productionUrl() ? "live" : "mock",
    payments: env.tapSecretKey()?.startsWith("sk_test_") ? "live" : "mock",
  } as const;
}

/** Integrations that matter for the change-request flow (payments has its own «دفع تجريبي» label). */
export const anyMock = () => {
  const { payments: _payments, ...rest } = integrationModes();
  void _payments;
  return Object.values(rest).includes("mock");
};
