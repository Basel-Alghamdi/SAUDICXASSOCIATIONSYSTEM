import { allow, clientKey } from "@/features/member-madar/rateLimit";
import { publicInfo } from "@/features/member-madar/service";

export const dynamic = "force-dynamic";

/** Members' «مدار»: public facts (plans, upcoming events). No personal data. */
export async function GET(req: Request) {
  if (!allow(`info:${clientKey(req)}`, 60, 60_000)) return Response.json({ error: "طلبات كثيرة، حاول بعد دقيقة." }, { status: 429 });
  const topic = new URL(req.url).searchParams.get("topic") ?? "";
  if (!["plans", "events"].includes(topic)) return Response.json({ error: "موضوع غير معروف." }, { status: 400 });
  try {
    return Response.json({ text: await publicInfo(topic) }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    console.error("[member info]", topic, e);
    return Response.json({ error: "تعذّر جلب المعلومات الآن." }, { status: 500 });
  }
}
