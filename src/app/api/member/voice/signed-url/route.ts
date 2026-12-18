import { env } from "@/lib/env";
import { memberAgentId } from "@/features/member-madar/agent";
import { allow, clientKey } from "@/features/member-madar/rateLimit";

export const dynamic = "force-dynamic";

/** Per-session signed URL for the members' «مدار» (public, rate-limited). The API key never reaches the browser. */
export async function GET(req: Request) {
  if (!allow(`member-session:${clientKey(req)}`, 20, 60 * 60_000)) return Response.json({ error: "rate_limited" }, { status: 429 });
  const key = env.elevenLabsApiKey();
  const agent = memberAgentId();
  if (!key || !agent) return Response.json({ error: "voice_not_configured" }, { status: 503 });
  const res = await fetch(`https://api.elevenlabs.io/v1/convai/conversation/get-signed-url?agent_id=${encodeURIComponent(agent)}`, {
    headers: { "xi-api-key": key },
    cache: "no-store",
  });
  if (!res.ok) {
    console.error("[member voice] signed url failed", res.status);
    return Response.json({ error: "voice_unavailable" }, { status: 502 });
  }
  const { signed_url } = (await res.json()) as { signed_url?: string };
  return Response.json({ signedUrl: signed_url }, { headers: { "Cache-Control": "no-store" } });
}
