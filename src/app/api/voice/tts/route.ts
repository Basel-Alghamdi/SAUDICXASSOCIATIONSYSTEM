import { env } from "@/lib/env";
import { getCurrentStaff } from "@/lib/auth";
import { speakable } from "@/features/voice/chat";

export const dynamic = "force-dynamic";

// «مدار» speaks with the Noor (Saudi Arabic) voice. Agents can't use Noor (its owner keeps live moderation on),
// so voice calls run the agent in text mode and read its answers aloud here.
const VOICE = process.env.MADAR_TTS_VOICE_ID || "qIEmD8sfi4dghtzs0qfd";
const MODEL = process.env.MADAR_TTS_MODEL || "eleven_turbo_v2_5";

export async function POST(req: Request) {
  const staff = await getCurrentStaff();
  if (!staff) return Response.json({ error: "unauthorized" }, { status: 401 });
  const key = env.elevenLabsApiKey();
  if (!key) return Response.json({ error: "voice_not_configured" }, { status: 503 });
  const { text } = (await req.json().catch(() => ({}))) as { text?: string };
  const say = speakable(String(text ?? ""));
  if (!say) return Response.json({ error: "empty" }, { status: 400 });
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE}/stream?output_format=mp3_44100_64`, {
    method: "POST",
    headers: { "xi-api-key": key, "content-type": "application/json", accept: "audio/mpeg" },
    body: JSON.stringify({ text: say, model_id: MODEL, language_code: "ar" }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok || !res.body) {
    console.error("[voice] tts failed", res.status);
    return Response.json({ error: "tts_unavailable" }, { status: 502 });
  }
  return new Response(res.body, { headers: { "content-type": "audio/mpeg", "cache-control": "no-store" } });
}
