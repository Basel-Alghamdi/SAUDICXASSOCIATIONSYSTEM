import { env } from "@/lib/env";
import { getCurrentStaff } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Per-session signed URL for the private voice agent. The API key never reaches the browser. */
export async function GET() {
  const staff = await getCurrentStaff();
  if (!staff) return Response.json({ error: "unauthorized" }, { status: 401 });
  const key = env.elevenLabsApiKey();
  const agent = env.elevenLabsAgentId();
  if (!key || !agent) return Response.json({ error: "voice_not_configured" }, { status: 503 });
  const res = await fetch(`https://api.elevenlabs.io/v1/convai/conversation/get-signed-url?agent_id=${encodeURIComponent(agent)}`, {
    headers: { "xi-api-key": key },
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    console.error("[voice] signed url failed", res.status);
    return Response.json({ error: "voice_unavailable" }, { status: 502 });
  }
  const { signed_url } = (await res.json()) as { signed_url?: string };
  return Response.json({ signedUrl: signed_url }, { headers: { "Cache-Control": "no-store" } });
}
