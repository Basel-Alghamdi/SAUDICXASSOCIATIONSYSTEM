import { isSupabaseConfigured } from "@/lib/env";
import { adminDb } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!isSupabaseConfigured()) {
    return Response.json({ ok: false, db: "not_configured" }, { status: 503 });
  }
  const { error } = await adminDb().from("settings").select("key", { head: true, count: "exact" });
  if (error) return Response.json({ ok: false, db: "error" }, { status: 503 });
  return Response.json({ ok: true, db: "ok" }, { headers: { "Cache-Control": "no-store" } });
}
