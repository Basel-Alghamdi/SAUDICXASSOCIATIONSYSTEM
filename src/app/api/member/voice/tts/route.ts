import { env } from "@/lib/env";
import { speakable } from "@/features/voice/chat";
import { allow, clientKey } from "@/features/member-madar/rateLimit";

export const dynamic = "force-dynamic";

// Same Noor voice as the staff «مدار» (see /api/voice/tts), public and rate-limited, short answers only.
const VOICE = process.env.MADAR_TTS_VOICE_ID || "qIEmD8sfi4dghtzs0qfd";
const MODEL = process.env.MADAR_TTS_MODEL || "eleven_turbo_v2_5";

export async function POST(req: Request) {
  if (!allow(`member-tts:${clientKey(req)}`, 60, 60 * 60_000)) return Response.json({ error: "rate_limited" }, { status: 429 });
  const key = env.elevenLabsApiKey();
  if (!key) return Response.json({ error: "voice_not_configured" }, { status: 503 });
  const { text } = (await req.json().catch(() => ({}))) as { text?: string };
  const say = speakable(String(text ?? "")).slice(0, 700);
  if (!say) return Response.json({ error: "empty" }, { status: 400 });
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE}/stream?output_format=mp3_44100_64`, {
    method: "POST",
    headers: { "xi-api-key": key, "content-type": "application/json", accept: "audio/mpeg" },
    body: JSON.stringify({ text: say, model_id: MODEL, language_code: "ar" }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok || !res.body) {
    console.error("[member voice] tts failed", res.status);
    return Response.json({ error: "tts_unavailable" }, { status: 502 });
  }
  return new Response(res.body, { headers: { "content-type": "audio/mpeg", "cache-control": "no-store" } });
}
