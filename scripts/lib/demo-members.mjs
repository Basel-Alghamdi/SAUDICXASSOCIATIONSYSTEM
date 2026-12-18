// FAKE demo members for Madar. Deterministic (same output every run) so demo resets are stable.
// Every row is marked is_demo = true and uses @example.com addresses (never a real person).
import { createClient } from "@supabase/supabase-js";

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

const MALE = ["محمد", "عبدالله", "فهد", "خالد", "سعود", "تركي", "ناصر", "عبدالعزيز", "سلطان", "ماجد", "يوسف", "عمر", "بندر", "فيصل", "نايف", "راكان", "مشعل", "حمد", "سامي", "زياد"];
const FEMALE = ["نورة", "سارة", "ريم", "هيفاء", "لمى", "منيرة", "العنود", "جواهر", "دانة", "شهد", "رهف", "أمل", "هند", "مها", "غادة", "لينا", "أروى", "بشاير", "وعد", "ندى"];
const FAMILY = ["القحطاني", "العتيبي", "الغامدي", "الزهراني", "الشمري", "الدوسري", "الحربي", "المطيري", "السبيعي", "العنزي", "الشهري", "الأحمدي", "البقمي", "الرشيدي", "السلمي", "الجهني", "العمري", "التميمي", "الحارثي", "المالكي"];
const CITIES = ["الرياض", "الرياض", "الرياض", "جدة", "جدة", "الدمام", "الخبر", "مكة المكرمة", "المدينة المنورة", "أبها", "بريدة", "الطائف", "تبوك"];
const JOBS = ["أخصائي تجربة عميل", "مدير تجربة العملاء", "محلل رحلة العميل", "مشرف خدمة عملاء", "قائد فريق مركز اتصال", "مستشار تجربة عميل", "أخصائي جودة الخدمة", "مدير علاقات العملاء", "باحث تجربة مستخدم", "مدير التميز المؤسسي"];
const ORGS = {
  STARTUP: ["شركة رحلة للحلول الرقمية", "منصة صدى للاستبيانات", "شركة نَبض لتحليلات العملاء", "تطبيق دلّني للخدمات", "شركة واصل للاتصال الذكي", "استوديو أثر لتصميم الخدمات"],
  GOLD: ["مجموعة الأفق للتجزئة", "شركة السحاب للاتصالات", "بنك الريادة"],
  DIAMOND: ["الشركة الوطنية للخدمات المتكاملة"],
};
const SECTORS = { STARTUP: "تقنية", GOLD: "تجزئة واتصالات ومصارف", DIAMOND: "خدمات" };

const omitKey = (row) => Object.fromEntries(Object.entries(row).filter(([k]) => k !== "key"));
const iso = (d) => d.toISOString().slice(0, 10);
const addDays = (d, n) => new Date(d.getTime() + n * 86400000);
const addMonths = (d, n) => { const x = new Date(d); x.setUTCMonth(x.getUTCMonth() + n); return x; };

/** Pure: builds the demo rows relative to `today` (UTC date of the association's day). */
export function buildDemoData(today = new Date()) {
  const r = rng(20261218);
  const pick = (a) => a[Math.floor(r() * a.length)];
  const t0 = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));

  // The association's real figure (its answers to the hackathon teams, 2026): 187 individual members in force,
  // 118 منتسب and 69 سفير. All 187 are in force here (some ending within 60 days); the lapsed members the demo
  // needs (renewals, monitoring) come on top as former members, so the active count matches the real one.
  const ACTIVE_INDIVIDUALS = [...Array(118).fill("AFFILIATE"), ...Array(69).fill("AMBASSADOR")];
  const ORG_PLANS = [...Array(6).fill("STARTUP"), ...Array(3).fill("GOLD"), "DIAMOND"];
  const LAPSED_INDIVIDUALS = [...Array(16).fill("AFFILIATE"), ...Array(8).fill("AMBASSADOR")];
  const plan = [...ACTIVE_INDIVIDUALS, ...ORG_PLANS, ...LAPSED_INDIVIDUALS];
  const firstLapsed = ACTIVE_INDIVIDUALS.length + ORG_PLANS.length;
  const buckets = plan.map((_, i) => (i >= firstLapsed ? "expired" : i % 11 === 3 ? "expiring" : "active"));

  const organizations = [];
  const members = [];
  const memberships = [];
  let personNo = 0;
  const orgIndex = { STARTUP: 0, GOLD: 0, DIAMOND: 0 };

  plan.forEach((code, i) => {
    const bucket = buckets[i];
    const daysLeft = bucket === "expiring" ? 3 + Math.floor(r() * 55) : bucket === "expired" ? -(5 + Math.floor(r() * 200)) : 61 + Math.floor(r() * 300);
    const ends = addDays(t0, daysLeft);
    const starts = addMonths(ends, -12);
    const ms = {
      plan_code: code,
      membership_number: `CX-${String(1001 + i)}`,
      status: bucket === "expired" ? "expired" : "active",
      starts_at: iso(starts),
      ends_at: iso(ends),
      is_demo: true,
    };
    if (code in ORGS) {
      const name = ORGS[code][orgIndex[code]++];
      const contactFirst = pick(r() < 0.5 ? MALE : FEMALE);
      const n = organizations.length + 1;
      organizations.push({
        key: `org${n}`,
        name,
        cr_number: `10${String(10000000 + Math.floor(r() * 89999999))}`,
        sector: SECTORS[code],
        city: pick(CITIES),
        contact_name: `${contactFirst} ${pick(FAMILY)}`,
        contact_email: `org${n}@example.com`,
        contact_phone: `05${String(Math.floor(r() * 1e8)).padStart(8, "0")}`,
        is_demo: true,
      });
      memberships.push({ ...ms, org_key: `org${n}` });
    } else {
      personNo++;
      const female = r() < 0.45;
      members.push({
        key: `m${personNo}`,
        full_name: `${pick(female ? FEMALE : MALE)} ${pick(MALE)} ${pick(FAMILY)}`,
        email: `member${personNo}@example.com`,
        phone: `05${String(Math.floor(r() * 1e8)).padStart(8, "0")}`,
        city: pick(CITIES),
        job_title: pick(JOBS),
        is_demo: true,
      });
      memberships.push({ ...ms, member_key: `m${personNo}` });
    }
  });
  return { organizations, members, memberships };
}

/** Deletes all is_demo membership data and inserts a fresh demo set. Returns counts. */
export async function seedDemoMembers({ url, serviceKey, today = new Date() }) {
  const db = createClient(url, serviceKey, { auth: { persistSession: false } });
  const must = (res, what) => { if (res.error) throw new Error(`${what}: ${res.error.message}`); return res.data; };

  // Remove previous demo rows (children first).
  for (const t of ["payments", "memberships", "applications", "members", "organizations"]) {
    must(await db.from(t).delete().eq("is_demo", true), `clear ${t}`);
  }

  const plans = must(await db.from("membership_plans").select("id, code, price_sar"), "plans");
  const planBy = Object.fromEntries(plans.map((p) => [p.code, p]));
  const data = buildDemoData(today);

  const orgRows = must(await db.from("organizations").insert(data.organizations.map(omitKey)).select("id"), "organizations");
  const orgId = Object.fromEntries(data.organizations.map((o, i) => [o.key, orgRows[i].id]));
  const memberRows = must(await db.from("members").insert(data.members.map(omitKey)).select("id"), "members");
  const memberId = Object.fromEntries(data.members.map((m, i) => [m.key, memberRows[i].id]));

  const msRows = must(
    await db
      .from("memberships")
      .insert(
        data.memberships.map(({ plan_code, member_key, org_key, ...ms }) => ({
          ...ms,
          plan_id: planBy[plan_code].id,
          member_id: member_key ? memberId[member_key] : null,
          organization_id: org_key ? orgId[org_key] : null,
        })),
      )
      .select("id, plan_id, starts_at"),
    "memberships",
  );
  const priceByPlanId = Object.fromEntries(plans.map((p) => [p.id, p.price_sar === null ? 150000 : Number(p.price_sar)]));
  must(
    await db.from("payments").insert(
      msRows.map((m) => ({
        membership_id: m.id,
        amount_sar: priceByPlanId[m.plan_id],
        status: "paid",
        provider: "demo",
        provider_ref: "demo-seed",
        paid_at: `${m.starts_at}T09:00:00Z`,
        is_demo: true,
      })),
    ),
    "payments",
  );

  // A few pending applications so the review flow can be demoed (all @example.com: no real email).
  const apps = [
    { plan: "AMBASSADOR", status: "submitted", name: "سارة محمد العتيبي", email: "applicant1@example.com", phone: "0551112233",
      data: { full_name: "سارة محمد العتيبي", email: "applicant1@example.com", phone: "0551112233", city: "الرياض", job_title: "مديرة تجربة العملاء", employer: "شركة مثال للتجزئة", sector: "تجزئة", cx_experience: "٨–١٥ سنة", motivation: "أرغب بالمشاركة في لجان الجمعية ونقل تجربتنا في قياس رضا العملاء." } },
    { plan: "AFFILIATE", status: "submitted", name: "فهد عبدالله الحربي", email: "applicant2@example.com", phone: "0503334455",
      data: { full_name: "فهد عبدالله الحربي", email: "applicant2@example.com", phone: "0503334455", city: "جدة", job_title: "أخصائي خدمة عملاء", employer: "مستشفى مثال", sector: "صحي", cx_experience: "١–٣ سنوات" } },
    { plan: "STARTUP", status: "submitted", name: "ريم الزهراني — شركة مسار للحلول", email: "applicant3@example.com", phone: "0567778899",
      data: { org_name: "شركة مسار للحلول", cr_number: "1010998877", sector: "اتصالات وتقنية", city: "الخبر", employees: "١–٤٩", contact_name: "ريم الزهراني", contact_title: "الرئيسة التنفيذية", email: "applicant3@example.com", phone: "0567778899" } },
    { plan: "SUPPORTER", status: "submitted", name: "عبدالعزيز سعود الدوسري", email: "applicant4@example.com", phone: "0549990011",
      data: { full_name: "عبدالعزيز سعود الدوسري", email: "applicant4@example.com", phone: "0549990011", city: "الرياض", job_title: "رجل أعمال", employer: "مستقل", sector: "أخرى", cx_experience: "أكثر من ١٥ سنة", motivation: "دعم الجمعية ورسالتها." } },
  ];
  must(
    await db.from("applications").insert(
      apps.map((a) => ({
        plan_id: planBy[a.plan].id, kind: "new", status: a.status, applicant_name: a.name, applicant_email: a.email, applicant_phone: a.phone,
        data: { ...a.data, plan_code: a.plan }, is_demo: true,
      })),
    ),
    "applications",
  );
  return { organizations: orgRows.length, members: memberRows.length, memberships: msRows.length, applications: apps.length };
}
