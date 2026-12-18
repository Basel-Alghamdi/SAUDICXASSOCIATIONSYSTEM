import { getCurrentStaff } from "@/lib/auth";
import { isTopic, topicAllowed } from "@/features/voice/lookup";
import { lookup } from "@/features/voice/lookupData";

export const dynamic = "force-dynamic";

/** «مدار» reads platform data for the logged-in user (role-checked per topic). Returns short Arabic text. */
export async function GET(req: Request) {
  const staff = await getCurrentStaff();
  if (!staff) return Response.json({ error: "unauthorized" }, { status: 401 });
  const url = new URL(req.url);
  const topic = url.searchParams.get("topic");
  if (!isTopic(topic)) return Response.json({ error: "موضوع غير معروف." }, { status: 400 });
  if (!topicAllowed(staff.role, topic)) return Response.json({ error: "هذه المعلومات ليست ضمن صلاحياتك." }, { status: 403 });
  try {
    return Response.json({ text: await lookup(topic, (url.searchParams.get("q") ?? "").slice(0, 80)) });
  } catch (e) {
    console.error("[agent lookup]", topic, e);
    return Response.json({ error: "تعذّر جلب المعلومات الآن." }, { status: 500 });
  }
}
