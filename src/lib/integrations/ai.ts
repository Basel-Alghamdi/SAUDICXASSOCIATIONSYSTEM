import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";
import { env } from "@/lib/env";

let client: Anthropic | undefined;
const getClient = () => (client ??= new Anthropic({ apiKey: env.anthropicApiKey(), maxRetries: 2, timeout: 60_000 }));

export const isAiLive = () => Boolean(env.anthropicApiKey());

export class AiUnavailableError extends Error {}

/**
 * One structured call: the model's answer is validated against `schema`.
 * Uses structured outputs (forced tool_choice is rejected by current models), and the
 * server-side refusal fallback so a classifier false-positive doesn't drop the request.
 */
export async function structuredCall<S extends z.ZodType>(opts: {
  schema: S;
  system: string;
  user: string;
  maxTokens?: number;
}): Promise<z.infer<S>> {
  if (!isAiLive()) throw new AiUnavailableError("ANTHROPIC_API_KEY is not set");
  const message = await getClient().beta.messages.parse({
    model: env.anthropicModel(),
    max_tokens: opts.maxTokens ?? 4000,
    system: opts.system,
    messages: [{ role: "user", content: opts.user }],
    output_config: { effort: "low", format: betaZodOutputFormat(opts.schema) },
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
  });
  if (message.stop_reason === "refusal") throw new AiUnavailableError("model refused");
  if (message.stop_reason === "max_tokens") throw new AiUnavailableError("output truncated");
  const parsed = message.parsed_output;
  if (parsed == null) throw new AiUnavailableError("no parsable output");
  return parsed as z.infer<S>;
}
