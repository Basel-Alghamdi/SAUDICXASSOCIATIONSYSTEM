// FAKE demo events for Madar: 12 past events with realistic attendance (and certificates), plus 3 upcoming events
// with open registration. Deterministic. Every row is is_demo = true; registrants are the demo members
// (@example.com) plus a few fake non-members (@example.com). Real data is never touched.
import { createClient } from "@supabase/supabase-js";

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

const VENUES = [
  "مركز الملك عبدالله المالي (كافد)، الرياض",
  "فندق الفيصلية، الرياض",
  "غرفة جدة التجارية، جدة",
  "مقر الجمعية، حي الملقا، الرياض",
  "جامعة الأمير سلطان، الرياض",
  "واحة الظهران للعلوم والتقنية، الظهران",
];

// [kind, title, description, cpd_hours, capacity, mode]
const PAST = [
  ["workshop", "ورشة قياس رضا العملاء (CSAT وNPS)", "كيف تبني مؤشرات رضا موثوقة، ومتى تستخدم NPS أو CSAT أو CES.", 3, 40, "in_person"],
  ["dialogue", "جلسة حوارية: تجربة العميل في القطاع الحكومي", "نقاش مفتوح مع قادة تجربة المستفيد في الجهات الحكومية.", 2, 120, "in_person"],
  ["workshop", "رسم رحلة العميل من الصفر", "تطبيق عملي على رسم رحلة عميل حقيقية ونقاط الألم فيها.", 4, 30, "in_person"],
  ["event", "ملتقى تجربة العميل الشتوي 2026", "الملتقى السنوي لأعضاء الجمعية: جلسات، قصص نجاح، وتواصل.", 6, 200, "in_person"],
  ["program", "برنامج قائد تجربة العميل (الدفعة الأولى)", "برنامج تطويري مكثف لقادة فرق تجربة العميل.", 12, 25, "in_person"],
  ["workshop", "صوت العميل: من الاستبيان إلى القرار", "تحويل ملاحظات العملاء إلى قرارات تشغيلية.", 3, 50, "online"],
  ["dialogue", "جلسة حوارية: الذكاء الاصطناعي في مراكز الاتصال", "فرص وتحديات الأتمتة دون خسارة اللمسة الإنسانية.", 2, 150, "online"],
  ["workshop", "تصميم الخدمات (Service Design) للمبتدئين", "أدوات تصميم الخدمة: Blueprint وPersona.", 4, 35, "in_person"],
  ["event", "يوم تجربة العميل العالمي", "احتفال الجمعية بيوم تجربة العميل العالمي مع جلسات قصيرة.", 3, 150, "in_person"],
  ["workshop", "إدارة الشكاوى وتحويلها لفرص", "منهجية استقبال الشكوى وتحليل أسبابها الجذرية.", 3, 40, "online"],
  ["dialogue", "جلسة حوارية: تجربة الموظف قبل تجربة العميل", "العلاقة بين رضا الموظفين ورضا العملاء.", 2, 100, "online"],
  ["workshop", "قياس العائد من تجربة العميل (ROI)", "ربط مؤشرات التجربة بالإيرادات والتكاليف.", 3, 40, "in_person"],
];
// days from today (past events are spread over the last ~11 months)
const PAST_OFFSETS = [-330, -300, -270, -240, -205, -175, -145, -120, -75, -45, -25, -9];
const UPCOMING = [
  ["workshop", "ورشة كتابة رسائل العملاء بلغة واضحة", "كيف تكتب رسائل ورسائل نصية يفهمها العميل من أول مرة.", 3, 40, "in_person", 4, false],
  ["dialogue", "جلسة حوارية: مستقبل تجربة العميل في رؤية 2030", "نقاش مع خبراء حول أولويات تجربة العميل في المرحلة القادمة.", 2, 150, "online", 9, true],
  ["program", "برنامج قائد تجربة العميل (الدفعة الثانية)", "برنامج تطويري مكثف لقادة فرق تجربة العميل. للأعضاء فقط.", 12, 25, "in_person", 21, false],
];

const FIRST = ["محمد", "نورة", "عبدالله", "سارة", "فهد", "ريم", "خالد", "لمى", "سلطان", "هند"];
const LAST = ["الحربي", "العتيبي", "القرشي", "اليامي", "الشريف", "باعشن", "الفيفي", "النعيمي"];

const addDays = (d, n) => new Date(d.getTime() + n * 86400000);
/** Riyadh 18:00 on the day `n` days from today. */
const eveningAt = (today, n, hour = 18) => {
  const d = addDays(today, n);
  return new Date(`${d.toISOString().slice(0, 10)}T${String(hour).padStart(2, "0")}:00:00+03:00`);
};
const slugFor = (i) => `demo${String(i).padStart(2, "0")}${"abcdefghij"[i % 10]}x`;

/** Deletes all is_demo events (registrations and certificates cascade) and inserts a fresh demo set. */
export async function seedDemoEvents({ url, serviceKey, today = new Date() }) {
  const db = createClient(url, serviceKey, { auth: { persistSession: false } });
  const must = (res, what) => { if (res.error) throw new Error(`${what}: ${res.error.message}`); return res.data; };
  const r = rng(181226);

  must(await db.from("events").delete().eq("is_demo", true), "clear demo events");

  const members = must(await db.from("members").select("id, full_name, email").eq("is_demo", true).order("email"), "demo members");
  const guests = Array.from({ length: 40 }, (_, i) => ({ id: null, full_name: `${FIRST[i % FIRST.length]} ${LAST[(i * 3) % LAST.length]}`, email: `guest${i + 1}@example.com` }));
  const pool = [...members, ...guests];
  const sample = (n) => {
    const copy = [...pool];
    const out = [];
    while (out.length < n && copy.length) out.push(copy.splice(Math.floor(r() * copy.length), 1)[0]);
    return out;
  };

  let regsInserted = 0;
  let certsInserted = 0;
  let serial = 0;
  const year = (d) => new Date(d.getTime() + 3 * 3600000).toISOString().slice(0, 4);

  const allEvents = [
    ...PAST.map((e, i) => ({ e, offset: PAST_OFFSETS[i], past: true, idx: i })),
    ...UPCOMING.map((e, i) => ({ e, offset: e[6], past: false, idx: PAST.length + i })),
  ];

  for (const { e, offset, past, idx } of allEvents) {
    const [kind, title, description, cpd, capacity, mode] = e;
    const starts = eveningAt(today, offset, mode === "online" ? 20 : 18);
    const hours = kind === "program" ? 6 : kind === "event" ? 5 : kind === "dialogue" ? 1.5 : 3;
    const ends = new Date(starts.getTime() + hours * 3600000);
    const membersOnly = !past && e[7] === false && kind === "program";
    const ev = must(
      await db
        .from("events")
        .insert({
          slug: slugFor(idx),
          kind,
          title,
          description,
          starts_at: starts.toISOString(),
          ends_at: ends.toISOString(),
          mode,
          location: mode === "in_person" ? VENUES[idx % VENUES.length] : null,
          online_url: mode === "online" ? "https://meet.example.com/madar-demo" : null,
          capacity,
          cpd_hours: cpd,
          registration_open: !past,
          audience: membersOnly ? "members" : "public",
          auto_accept: past ? true : Boolean(e[7]),
          reminder_sent_at: past ? starts.toISOString() : null,
          certificates_issued_at: past ? ends.toISOString() : null,
          is_demo: true,
        })
        .select("id")
        .single(),
      `event ${title}`,
    );

    // Registrations: past events fill 70–100% of capacity (capped), upcoming ones are partly filled.
    const fill = past ? 0.7 + r() * 0.3 : 0.25 + r() * 0.35;
    const accepted = Math.min(Math.round(capacity * fill), pool.length - 20);
    const extra = past ? Math.round(accepted * 0.12) : Math.round(r() * 6); // declined/waitlisted or pending
    const people = sample(accepted + extra);
    const attendRate = 0.55 + r() * 0.35;
    const rows = people.map((p, k) => {
      const isAccepted = k < accepted;
      const status = isAccepted ? "accepted" : past ? (k % 2 ? "declined" : "waitlisted") : e[7] ? "waitlisted" : "pending";
      const created = addDays(starts, -(3 + Math.floor(r() * 20)));
      const attended = past && isAccepted && r() < attendRate;
      return {
        event_id: ev.id,
        member_id: p.id,
        name: p.full_name,
        email: p.email,
        phone: `05${String(10000000 + Math.floor(r() * 89999999))}`,
        is_member: Boolean(p.id),
        status,
        decided_at: status === "pending" ? null : created.toISOString(),
        checked_in_at: attended ? new Date(starts.getTime() + Math.floor(r() * 40) * 60000).toISOString() : null,
        reminder_sent_at: past && isAccepted ? addDays(starts, -1).toISOString() : null,
        is_demo: true,
        created_at: created.toISOString(),
      };
    });
    const inserted = must(await db.from("event_registrations").insert(rows).select("id, member_id, name, email, status, checked_in_at"), "registrations");
    regsInserted += inserted.length;

    if (past && cpd > 0) {
      const eventDate = new Date(starts.getTime() + 3 * 3600000).toISOString().slice(0, 10);
      const certs = inserted
        .filter((x) => x.status === "accepted" && x.checked_in_at)
        .map((x) => ({
          serial: `CX-CERT-${year(starts)}-D${String(++serial).padStart(4, "0")}`,
          verify_code: `DEMO${String(serial).padStart(6, "0")}`,
          event_id: ev.id,
          registration_id: x.id,
          member_id: x.member_id,
          recipient_name: x.name,
          recipient_email: x.email,
          program_title: title,
          cpd_hours: cpd,
          event_date: eventDate,
          template: {},
          emailed_at: ends.toISOString(),
          is_demo: true,
          issued_at: ends.toISOString(),
        }));
      if (certs.length) {
        must(await db.from("certificates").insert(certs), "certificates");
        certsInserted += certs.length;
      }
    }
  }
  return { demo_events: allEvents.length, demo_registrations: regsInserted, demo_certificates: certsInserted };
}
