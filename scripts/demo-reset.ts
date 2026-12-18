// Resets Madar to a clean demo state. DRY RUN by default; pass --yes to apply.
//
//   npm run demo:reset            # shows what would change, changes nothing
//   npm run demo:reset -- --yes   # applies
//
// WARNING: local and production share the same Supabase project, so --yes changes production data.
//
// What it does:
//   1. Plans back to the association's official values (سفير = 700, …).
//   2. Demo members, organizations, memberships, payments and applications reseeded (is_demo only).
//   3. Keeps T-0004 (no-code) and T-0005 (code, merged PR #7) as proof of completed tickets.
//      Deletes every other ticket (test runs) with its timeline and attachments.
//   4. Removes test applicants (emails containing "+madar-") and what they created.
// Never touched: staff accounts, audit_log (insert-only), email_log, message templates, settings
// other than the reminder bookkeeping.
import { createClient } from "@supabase/supabase-js";
import { seedDemoMembers } from "./lib/demo-members.mjs";
import { seedDemoEvents } from "./lib/demo-events.mjs";
import { seedDemoRenewals } from "./lib/demo-renewals.mjs";

const KEEP_TICKETS = [4, 5];
// Prices and benefits from the association's official profile («نبذة عن جمعية تجربة العميل 2026»). Note: the
// website's membership page shows سفير at 750 and another page at 1,000; the profile's 700 is kept until the
// association confirms one price.
const PLANS = [
  { code: "AFFILIATE", name_ar: "منتسب", price_sar: 250, active: true, benefits: ["الحصول على بطاقة عضوية المنتسب", "المشاركة في أنشطة الجمعية وفعالياتها", "امتيازات الأعضاء من الخصومات وغيرها مع شركاء الجمعية"] },
  { code: "AMBASSADOR", name_ar: "سفير", price_sar: 700, active: true, benefits: ["الحصول على بطاقة عضوية السفير", "المشاركة في أنشطة الجمعية وفعالياتها", "امتيازات الأعضاء من الخصومات وغيرها مع شركاء الجمعية", "الترحيب عبر منصات التواصل الاجتماعي والبريد الإلكتروني والموقع الخاص بالأعضاء"] },
  { code: "SUPPORTER", name_ar: "داعم", price_sar: 100000, active: true, benefits: ["الحصول على بطاقة عضوية الداعم", "المشاركة في أنشطة الجمعية وفعالياتها", "امتيازات الأعضاء من الخصومات وغيرها مع شركاء الجمعية", "الترحيب عبر منصات التواصل الاجتماعي والبريد الإلكتروني والموقع الخاص بالأعضاء", "حق الحضور والتصويت في الجمعية العمومية"] },
  { code: "STARTUP", name_ar: "ناشئة", price_sar: 5000, active: true, benefits: ["بطاقة العضوية", "الترحيب عبر منصات التواصل الاجتماعي والبريد الإلكتروني والموقع الخاص بالأعضاء", "التعريف بمنتجات المنشأة من خلال الجمعية", "إدراج المنشأة ضمن دليل منشآت الجمعية", "تقديم درع خاص للمنشأة"] },
  { code: "GOLD", name_ar: "ذهبية", price_sar: 20000, active: true, benefits: ["بطاقة العضوية", "الترحيب عبر منصات التواصل الاجتماعي والبريد الإلكتروني والموقع الخاص بالأعضاء", "التعريف بمنتجات المنشأة من خلال الجمعية", "إدراج المنشأة ضمن دليل منشآت الجمعية", "تقديم درع العضوية الذهبية للمنشأة", "أولوية الرعاية الذهبية لفعاليات الجمعية"] },
  { code: "DIAMOND", name_ar: "ماسية", price_sar: null, active: true, benefits: ["بطاقة العضوية", "الترحيب عبر منصات التواصل الاجتماعي والبريد الإلكتروني والموقع الخاص بالأعضاء", "التعريف بمنتجات المنشأة من خلال الجمعية", "إدراج المنشأة ضمن دليل منشآت الجمعية", "تقديم درع العضوية الماسية للمنشأة", "أولوية الرعاية الذهبية لفعاليات الجمعية", "توقيع اتفاقية شراكة استراتيجية وتقديم الخدمات بالشراكة مع الجمعية", "تخصيص 5 عضويات لسفير تجربة العميل", "3 مقاعد في لجنة التحكيم لجائزة تجربة العميل السعودية", "خدمات رفع نضج تجربة العميل: قياس النضج، دراسة الوضع الراهن، مقارنة معيارية، خطة تطوير، دليل استرشادي، تهيئة لمعايير الجائزة، وورش تدريبية"] },
];

const apply = process.argv.includes("--yes");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required (.env)");
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false } });

function must<T>(res: { data: T; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`${what}: ${res.error.message}`);
  return res.data;
}

/** Rows of a select, never null. */
function rows<T>(res: { data: T[] | null; error: { message: string } | null }, what: string): T[] {
  return must(res, what) ?? [];
}

async function main() {
  console.log(apply ? "APPLYING demo reset (production data!)" : "DRY RUN — nothing will change. Re-run with --yes to apply.\n");

  // --- what would change -------------------------------------------------------------------
  const tickets = rows(await db.from("tickets").select("id, number, attachments").not("number", "in", `(${KEEP_TICKETS.join(",")})`), "tickets");
  const testApps = rows(await db.from("applications").select("id, membership_id, member_id, organization_id, kind").ilike("applicant_email", "%+madar-%"), "test applications");
  const plans = rows(await db.from("membership_plans").select("code, price_sar, active"), "plans");
  const changedPlans = PLANS.filter((p) => {
    const cur = plans.find((x) => x.code === p.code);
    return !cur || Number(cur.price_sar ?? -1) !== (p.price_sar ?? -1) || cur.active !== p.active;
  });

  console.log(`tickets to delete (keeping ${KEEP_TICKETS.map((n) => `T-${String(n).padStart(4, "0")}`).join(", ")}): ${tickets.length}`);
  console.log(`test applicants to remove: ${testApps.length}`);
  console.log(`plans to restore: ${changedPlans.map((p) => p.code).join(", ") || "none (already original)"} (all 6 are rewritten)`);
  console.log("demo members/applications/events: reseeded (is_demo rows only); «[اختبار]» events, campaigns and announcements removed");
  if (!apply) return;

  // --- 1. plans ----------------------------------------------------------------------------
  for (const p of PLANS) {
    must(await db.from("membership_plans").update({ name_ar: p.name_ar, price_sar: p.price_sar, active: p.active, benefits: p.benefits }).eq("code", p.code), `plan ${p.code}`);
  }

  // --- 2. test applicants (created memberships/members/orgs/payments) ------------------------
  for (const a of testApps) {
    must(await db.from("payments").delete().eq("application_id", a.id), "test payments");
    if (a.kind === "new" && a.membership_id) {
      must(await db.from("payments").delete().eq("membership_id", a.membership_id), "test membership payments");
      must(await db.from("applications").update({ membership_id: null }).eq("id", a.id), "unlink");
      must(await db.from("memberships").delete().eq("id", a.membership_id), "test membership");
    }
    must(await db.from("applications").delete().eq("id", a.id), "test application");
    if (a.kind === "new" && a.member_id) must(await db.from("members").delete().eq("id", a.member_id), "test member");
    if (a.kind === "new" && a.organization_id) must(await db.from("organizations").delete().eq("id", a.organization_id), "test organization");
  }

  // --- 3. tickets ----------------------------------------------------------------------------
  const paths = tickets.flatMap((t) => (t.attachments as string[] | null) ?? []);
  if (paths.length) await db.storage.from("ticket-attachments").remove(paths);
  if (tickets.length) must(await db.from("tickets").delete().in("id", tickets.map((t) => t.id)), "tickets");

  // --- 4. demo members + bookkeeping ------------------------------------------------------
  // Test events created during rehearsals are titled «[اختبار] …».
  must(await db.from("events").delete().eq("is_demo", false).like("title", "[اختبار]%"), "test events");
  must(await db.from("campaigns").delete().like("subject", "%[اختبار]%"), "test campaigns");
  must(await db.from("announcements").delete().like("text", "[اختبار]%"), "test announcements");
  must(await db.from("member_risk").delete().not("membership_id", "is", null), "risk snapshots (recomputed by the jobs loop)");
  const seeded = { ...(await seedDemoMembers({ url: url!, serviceKey: key! })), ...(await seedDemoRenewals({ url: url!, serviceKey: key! })), ...(await seedDemoEvents({ url: url!, serviceKey: key! })) };
  must(await db.from("settings").delete().in("key", ["reminders_last_run", "risk_last_run"]), "settings"); // risk is recomputed by the jobs loop within a minute

  must(
    await db.from("audit_log").insert({
      actor_type: "system",
      actor_id: "demo-reset",
      action: "demo.reset",
      entity: "system",
      after: { tickets_deleted: tickets.length, test_applicants_removed: testApps.length, kept: KEEP_TICKETS, seeded },
    }),
    "audit",
  );
  console.log("\ndone:", { tickets_deleted: tickets.length, test_applicants_removed: testApps.length, ...seeded });
}

main().catch((e) => {
  console.error(String(e));
  process.exit(1);
});
