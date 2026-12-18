// FAKE demo renewal history: completed renewal applications for ~70% of the active demo memberships whose term
// began within the last year (as if they renewed then). Feeds the dashboard's renewal rate. is_demo only.
import { createClient } from "@supabase/supabase-js";

export async function seedDemoRenewals({ url, serviceKey, today = new Date() }) {
  const db = createClient(url, serviceKey, { auth: { persistSession: false } });
  const must = (res, what) => { if (res.error) throw new Error(`${what}: ${res.error.message}`); return res.data; };
  must(await db.from("applications").delete().eq("is_demo", true).eq("kind", "renewal"), "clear demo renewals");
  const since = new Date(today.getTime() - 365 * 86400000).toISOString().slice(0, 10);
  const rows = must(
    await db.from("membership_register").select("membership_id, member_id, organization_id, holder_name, holder_email, plan_code, starts_at, register_status").eq("is_demo", true).gte("starts_at", since).in("register_status", ["active", "expiring"]).order("membership_id"),
    "register",
  );
  const plans = Object.fromEntries(must(await db.from("membership_plans").select("id, code"), "plans").map((p) => [p.code, p.id]));
  const chosen = rows.filter((_, i) => i % 10 < 7);
  if (chosen.length) {
    must(
      await db.from("applications").insert(
        chosen.map((m) => {
          const at = new Date(`${m.starts_at}T09:00:00+03:00`).toISOString();
          return {
            plan_id: plans[m.plan_code],
            member_id: m.member_id,
            organization_id: m.organization_id,
            membership_id: m.membership_id,
            kind: "renewal",
            status: "completed",
            applicant_name: m.holder_name,
            applicant_email: m.holder_email,
            is_demo: true,
            created_at: at,
            updated_at: at,
          };
        }),
      ),
      "renewals",
    );
  }
  return { demo_renewals: chosen.length };
}
