import "server-only";
import { env } from "@/lib/env";

/** Which integrations run for real and which run in mock mode (missing env vars). */
export function integrationModes() {
  return {
    email: env.senderApiKey() && env.senderFromEmail() ? "live" : "mock",
    ai: env.anthropicApiKey() ? "live" : "mock",
    github: env.githubBotToken() && env.githubOwner() && env.githubRepo() ? "live" : "mock",
    deploy: env.productionUrl() ? "live" : "mock",
  } as const;
}

export const anyMock = () => Object.values(integrationModes()).includes("mock");
