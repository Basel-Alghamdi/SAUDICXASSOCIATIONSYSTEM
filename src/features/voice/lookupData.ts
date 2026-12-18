// Loads what «مدار» asked for, as short Arabic text. Callers must check topicAllowed() first.
import "server-only";
import { adminDb } from "@/lib/supabase/admin";
import { ROLE_LABELS, type Role } from "@/lib/auth";
import { riyadhToday } from "@/features/memberships/activeCount";
import { loadDashboard } from "@/features/dashboard/service";
import { parseRange } from "@/features/dashboard/metrics";
import { REGISTER_STATUS, isRegisterStatus, searchFilter } from "@/features/members/register";
import { APPLICATION_STATUS } from "@/features/membership/journey";
import { LEVELS, type Level } from "@/features/monitoring/risk";
import { CAMPAIGN_STATUS, type CampaignStatus } from "@/features/campaigns/model";
import { listCampaigns } from "@/features/campaigns/service";
import { EVENT_KINDS, formatEventDate } from "@/features/events/model";
import { listText, sar, type Topic } from "./lookup";

const date = (iso: string | null) => (iso ? iso.slice(0, 10) : "—");

export async function lookup(topic: Topic, q: string): Promise<string> {
  const db = adminDb();
  const query = q.trim();

  switch (topic) {
    case "overview": {
      const today = riyadhToday();
      const d = await loadDashboard(parseRange(undefined, undefined, today));
      return [
        `اليوم ${today}.`,
        `الأعضاء الفاعلون: ${d.members.active} (تنتهي خلال 30 يوم: ${d.members.expiring30}، خلال 60 يوم: ${d.members.expiring60}).`,
        `حسب النوع: ${d.members.byType.map((t) => `${t.name} ${t.count}`).join("، ") || "—"}.`,
        `طلبات عضوية معلّقة: ${d.applicationsPending}.`,
        `نسبة التجديد هذه السنة: ${d.renewal.rate === null ? "—" : `${d.renewal.rate}٪`} (${d.renewal.renewed} جدّدوا، ${d.renewal.lapsed} لم يجددوا).`,
        `الإيرادات: هذا الشهر ${sar(d.revenue.month)}، هذه السنة ${sar(d.revenue.year)}.`,
        `الفعاليات: ${d.events.thisMonth} هذا الشهر، ${d.events.inRange} هذه السنة، نسبة الحضور ${d.events.attendanceRate ?? "—"}٪.`,
        `الشهادات الصادرة: ${d.certificates.total}. طلبات التطوير: ${d.tickets.done} منفّذ، ${d.tickets.inProgress} قيد التنفيذ.`,
      ].join("\n");
    }

    case "members": {
      const status = isRegisterStatus(query) ? query : null;
      const filter = status ? null : searchFilter(query);
      let sel = db
        .from("membership_register")
        .select("membership_number, holder_name, holder_email, city, plan_name_ar, ends_at, register_status, is_demo", { count: "exact" })
        .order("ends_at", { ascending: true })
        .limit(10);
      if (status) sel = sel.eq("register_status", status);
      else if (filter) sel = sel.or(filter);
      const { data, count } = await sel;
      const rows = data ?? [];
      const head = status ? `عدد العضويات «${REGISTER_STATUS[status].label}»: ${count ?? 0}.` : filter ? `نتائج البحث عن «${query}»: ${count ?? 0}.` : `إجمالي العضويات في السجل: ${count ?? 0}.`;
      return `${head}\n${listText(
        rows.map((r) => `${r.holder_name} — ${r.plan_name_ar}، ${REGISTER_STATUS[r.register_status as keyof typeof REGISTER_STATUS]?.label ?? r.register_status}، تنتهي ${date(r.ends_at)}، رقم ${r.membership_number ?? "—"}${r.city ? `، ${r.city}` : ""}${r.is_demo ? " (تجريبي)" : ""}`),
        10,
        "ما لقيت أحد.",
      )}`;
    }

    case "team": {
      const { data } = await db.from("staff_profiles").select("full_name, role").eq("active", true).order("full_name");
      const rows = (data ?? []) as { full_name: string; role: Role }[];
      const wanted = (Object.keys(ROLE_LABELS) as Role[]).filter((r) => !query || ROLE_LABELS[r].includes(query) || query.includes(ROLE_LABELS[r]) || (query.includes("مجلس") && r === "board"));
      const roles = wanted.length ? wanted : (Object.keys(ROLE_LABELS) as Role[]);
      return roles
        .map((r) => {
          const names = rows.filter((x) => x.role === r).map((x) => x.full_name);
          return `${ROLE_LABELS[r]} (${names.length}): ${names.join("، ") || "لا أحد مسجّل في المنصة"}`;
        })
        .join("\n");
    }

    case "applications": {
      const { data, count } = await db
        .from("applications")
        .select("kind, status, applicant_name, created_at, is_demo, membership_plans(name_ar)", { count: "exact" })
        .in("status", ["submitted", "under_review", "awaiting_board", "awaiting_payment"])
        .order("created_at", { ascending: true })
        .limit(10);
      const rows = (data ?? []) as unknown as { kind: string; status: string; applicant_name: string | null; created_at: string; is_demo: boolean; membership_plans: { name_ar: string } | null }[];
      return `طلبات العضوية المفتوحة: ${count ?? 0}.\n${listText(
        rows.map((r) => `${r.applicant_name ?? "—"} — ${r.membership_plans?.name_ar ?? ""}${r.kind === "renewal" ? " (تجديد)" : ""}، ${APPLICATION_STATUS[r.status]?.label ?? r.status}، منذ ${date(r.created_at)}${r.is_demo ? " (تجريبي)" : ""}`),
        10,
        "ما فيه طلبات منتظرة.",
      )}`;
    }

    case "risk": {
      const level: Level = query.includes("متوسط") ? "medium" : query.includes("منخفض") ? "low" : "high";
      const { data, count } = await db.from("member_risk").select("membership_id, score, reasons", { count: "exact" }).eq("level", level).order("score", { ascending: false }).limit(8);
      const rows = data ?? [];
      const ids = rows.map((r) => r.membership_id);
      const { data: reg } = ids.length ? await db.from("membership_register").select("membership_id, holder_name, plan_name_ar, ends_at").in("membership_id", ids) : { data: [] };
      const byId = new Map((reg ?? []).map((r) => [r.membership_id, r]));
      return `أعضاء احتمال مغادرتهم «${LEVELS[level].label}»: ${count ?? 0}.\n${listText(
        rows.map((r) => {
          const h = byId.get(r.membership_id);
          const why = ((r.reasons as string[]) ?? []).slice(0, 2).join("، ");
          return `${h?.holder_name ?? "—"} (${h?.plan_name_ar ?? ""}) — ${r.score}٪${why ? `: ${why}` : ""}`;
        }),
        8,
        "ما فيه أحد في هذا المستوى.",
      )}`;
    }

    case "events": {
      const now = new Date().toISOString();
      const [{ data: up }, { data: past }] = await Promise.all([
        db.from("events").select("id, title, kind, starts_at, capacity, registration_open").gte("starts_at", now).order("starts_at").limit(6),
        db.from("events").select("id, title, kind, starts_at").lt("starts_at", now).order("starts_at", { ascending: false }).limit(4),
      ]);
      const ids = [...(up ?? []), ...(past ?? [])].map((e) => e.id);
      const { data: regs } = ids.length ? await db.from("event_registrations").select("event_id, status, checked_in_at").in("event_id", ids) : { data: [] };
      const stat = (id: string) => {
        const acc = (regs ?? []).filter((r) => r.event_id === id && r.status === "accepted");
        return { accepted: acc.length, attended: acc.filter((r) => r.checked_in_at).length };
      };
      const kind = (k: string) => EVENT_KINDS[k as keyof typeof EVENT_KINDS] ?? "فعالية";
      return [
        "القادمة:",
        listText((up ?? []).map((e) => `${kind(e.kind)} «${e.title}» — ${formatEventDate(e.starts_at)}، مقبول ${stat(e.id).accepted}${e.capacity ? ` من ${e.capacity} مقعد` : ""}${e.registration_open ? "" : "، التسجيل مغلق"}`), 6, "ما فيه فعاليات قادمة."),
        "الأخيرة:",
        listText((past ?? []).map((e) => { const s = stat(e.id); return `«${e.title}» — ${formatEventDate(e.starts_at)}، حضر ${s.attended} من ${s.accepted}`; }), 4, "—"),
      ].join("\n");
    }

    case "campaigns": {
      const list = (await listCampaigns()).slice(0, 6);
      return listText(
        list.map((c) => `«${c.subject}» — ${CAMPAIGN_STATUS[c.status as CampaignStatus] ?? c.status}${c.sent_at ? ` ${date(c.sent_at)}` : ""}: أُرسل ${c.stats?.sent ?? 0}، تجريبي ${c.stats?.demo ?? 0}، نقر ${c.stats?.clicked ?? 0}`),
        6,
        "ما فيه حملات بعد.",
      );
    }

    case "plans": {
      const { data } = await db.from("membership_plans").select("name_ar, kind, price_sar, duration_months, active").order("sort");
      return listText(
        (data ?? []).map((p) => `${p.name_ar} (${p.kind === "organization" ? "منشآت" : "أفراد"}) — ${p.price_sar === null ? "بالاتفاق" : sar(Number(p.price_sar))} لمدة ${p.duration_months} شهر${p.active ? "" : "، موقوفة"}`),
        12,
      );
    }

    case "activity": {
      const { data } = await db.from("audit_log").select("action, entity, actor_type, created_at").order("created_at", { ascending: false }).limit(10);
      return listText((data ?? []).map((a) => `${a.created_at.slice(0, 16).replace("T", " ")} — ${a.action} (${a.entity})`), 10, "السجل فاضي.");
    }
  }
}
