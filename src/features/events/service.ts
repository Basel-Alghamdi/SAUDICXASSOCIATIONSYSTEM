import "server-only";
import { adminDb } from "@/lib/supabase/admin";
import { logAction } from "@/lib/audit";
import type { Staff } from "@/lib/auth";
import { env } from "@/lib/env";
import { renderEmail, sendEmail, type EmailAttachment } from "@/lib/integrations/email";
import { isDemoAddress } from "@/lib/integrations/emailFormat";
import { renderCertificatePdf } from "@/features/certificates/pdf";
import { normalizeTemplate, type CertificateTemplate } from "@/features/certificates/template";
import {
  EVENT_KINDS,
  buildIcs,
  dueForReminder,
  eventColumns,
  formatEventDate,
  hasSeat,
  initialStatus,
  placeLabel,
  qualifiesForCertificate,
  registrationBlocker,
  type EventForm,
  type EventRow,
  type RegStatus,
  type RegistrationInput,
  type RegistrationRow,
} from "./model";

export class EventError extends Error {
  constructor(public userMessage: string) {
    super(userMessage);
  }
}

const EVENT_COLS =
  "id, slug, kind, title, description, starts_at, ends_at, mode, location, online_url, capacity, cpd_hours, registration_open, audience, auto_accept, reminder_sent_at, certificates_issued_at, is_demo, created_at";
const REG_COLS =
  "id, event_id, member_id, name, email, phone, is_member, status, public_token, checkin_token, checked_in_at, reminder_sent_at, is_demo, created_at";

/** ilike pattern that matches exactly (case-insensitive): escape the LIKE wildcards. */
const likeExact = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

const asEvent = (r: Record<string, unknown>) => ({ ...r, cpd_hours: Number(r.cpd_hours ?? 0) }) as EventRow;

export const eventUrl = (ev: Pick<EventRow, "slug">) => `${env.appBaseUrl()}/events/${ev.slug}`;
export const checkinUrl = (token: string) => `${env.appBaseUrl()}/checkin/${token}`;
export const qrImageUrl = (token: string) => `${env.appBaseUrl()}/api/events/qr/${token}`;
export const ticketUrl = (publicToken: string) => `${env.appBaseUrl()}/events/r/${publicToken}`;

// ---------- reads ----------

export type EventStats = { accepted: number; attended: number; pending: number; waitlisted: number; declined: number; total: number };

export async function listEvents(): Promise<(EventRow & { stats: EventStats })[]> {
  const db = adminDb();
  const { data: events } = await db.from("events").select(EVENT_COLS).order("starts_at", { ascending: false }).limit(500);
  const { data: regs } = await db.from("event_registrations").select("event_id, status, checked_in_at").limit(50000);
  const stats = new Map<string, EventStats>();
  for (const r of regs ?? []) {
    const s = stats.get(r.event_id) ?? { accepted: 0, attended: 0, pending: 0, waitlisted: 0, declined: 0, total: 0 };
    s.total++;
    if (r.status === "accepted") s.accepted++;
    if (r.status === "accepted" && r.checked_in_at) s.attended++;
    if (r.status === "pending") s.pending++;
    if (r.status === "waitlisted") s.waitlisted++;
    if (r.status === "declined") s.declined++;
    stats.set(r.event_id, s);
  }
  return (events ?? []).map((e) => ({ ...asEvent(e), stats: stats.get(e.id as string) ?? { accepted: 0, attended: 0, pending: 0, waitlisted: 0, declined: 0, total: 0 } }));
}

export async function getEvent(id: string): Promise<EventRow | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data } = await adminDb().from("events").select(EVENT_COLS).eq("id", id).maybeSingle();
  return data ? asEvent(data) : null;
}

export async function getEventBySlug(slug: string): Promise<EventRow | null> {
  if (!/^[a-z0-9-]{4,64}$/i.test(slug)) return null;
  const { data } = await adminDb().from("events").select(EVENT_COLS).eq("slug", slug).maybeSingle();
  return data ? asEvent(data) : null;
}

export async function listRegistrations(eventId: string): Promise<RegistrationRow[]> {
  const { data } = await adminDb().from("event_registrations").select(REG_COLS).eq("event_id", eventId).order("created_at", { ascending: true }).limit(5000);
  return (data ?? []) as RegistrationRow[];
}

export async function getRegistrationByToken(field: "public_token" | "checkin_token", token: string) {
  if (!/^[0-9a-f-]{36}$/i.test(token)) return null;
  const { data } = await adminDb().from("event_registrations").select(REG_COLS).eq(field, token).maybeSingle();
  if (!data) return null;
  const event = await getEvent(data.event_id as string);
  return event ? { reg: data as RegistrationRow, event } : null;
}

async function acceptedCount(eventId: string): Promise<number> {
  const { count } = await adminDb().from("event_registrations").select("id", { count: "exact", head: true }).eq("event_id", eventId).eq("status", "accepted");
  return count ?? 0;
}

export async function upcomingPublicEvents(): Promise<EventRow[]> {
  const { data } = await adminDb().from("events").select(EVENT_COLS).gte("starts_at", new Date().toISOString()).order("starts_at", { ascending: true }).limit(50);
  return (data ?? []).map(asEvent);
}

// ---------- admin: create / update ----------

export async function createEvent(staff: Staff, form: EventForm): Promise<EventRow> {
  const cols = eventColumns(form);
  const { data, error } = await adminDb().from("events").insert({ ...cols, created_by: staff.userId }).select(EVENT_COLS).single();
  if (error || !data) throw new EventError("تعذّر حفظ الفعالية. حاول مرة ثانية.");
  await logAction({ actorType: "user", actorId: staff.userId, action: "event.created", entity: "events", entityId: data.id as string, after: cols });
  return asEvent(data);
}

export async function updateEvent(staff: Staff, id: string, form: EventForm): Promise<void> {
  const before = await getEvent(id);
  if (!before) throw new EventError("الفعالية غير موجودة.");
  const cols = eventColumns(form);
  const { error } = await adminDb().from("events").update(cols).eq("id", id);
  if (error) throw new EventError("تعذّر حفظ التعديلات.");
  await logAction({ actorType: "user", actorId: staff.userId, action: "event.updated", entity: "events", entityId: id, before, after: cols });
  if (cols.auto_accept) await fillSeatsFromQueue(staff, id);
}

export async function setEventFlags(staff: Staff, id: string, flags: { registration_open?: boolean; auto_accept?: boolean }): Promise<void> {
  const before = await getEvent(id);
  if (!before) throw new EventError("الفعالية غير موجودة.");
  const { error } = await adminDb().from("events").update(flags).eq("id", id);
  if (error) throw new EventError("تعذّر الحفظ.");
  await logAction({ actorType: "user", actorId: staff.userId, action: "event.settings_changed", entity: "events", entityId: id, before: { registration_open: before.registration_open, auto_accept: before.auto_accept }, after: flags });
  if (flags.auto_accept) await fillSeatsFromQueue(staff, id);
}

/** With auto-accept on: accept pending, then waitlisted, registrations (oldest first) while seats remain. */
async function fillSeatsFromQueue(staff: Staff | null, eventId: string): Promise<number> {
  const ev = await getEvent(eventId);
  if (!ev || !ev.auto_accept) return 0;
  const regs = await listRegistrations(eventId);
  let accepted = regs.filter((r) => r.status === "accepted").length;
  const queue = [...regs.filter((r) => r.status === "pending"), ...regs.filter((r) => r.status === "waitlisted")];
  let n = 0;
  for (const r of queue) {
    if (!hasSeat(ev, accepted)) break;
    await applyDecision(staff, ev, r, "accepted");
    accepted++;
    n++;
  }
  return n;
}

// ---------- registration (public) ----------

export type RegisterResult = { status: RegStatus; publicToken: string; already: boolean };

export async function registerForEvent(slug: string, input: RegistrationInput): Promise<RegisterResult> {
  const ev = await getEventBySlug(slug);
  if (!ev) throw new EventError("الفعالية غير موجودة.");
  const blocker = registrationBlocker(ev);
  if (blocker) throw new EventError(blocker);

  const db = adminDb();
  const { data: existing } = await db.from("event_registrations").select("status, public_token").eq("event_id", ev.id).eq("email", input.email).maybeSingle();
  if (existing) return { status: existing.status as RegStatus, publicToken: existing.public_token as string, already: true };

  const { data: member } = await db.from("members").select("id").ilike("email", likeExact(input.email)).limit(1).maybeSingle();
  let activeMember = false;
  if (member) {
    const { count } = await db.from("membership_register").select("membership_id", { count: "exact", head: true }).eq("member_id", member.id).in("register_status", ["active", "expiring"]);
    activeMember = (count ?? 0) > 0;
  }
  if (ev.audience === "members" && !activeMember)
    throw new EventError("هذه الفعالية للأعضاء فقط. سجّل ببريدك المسجّل في العضوية، أو انضم للجمعية أولاً.");

  const status = initialStatus(ev, await acceptedCount(ev.id));
  const { data: reg, error } = await db
    .from("event_registrations")
    .insert({
      event_id: ev.id,
      member_id: member?.id ?? null,
      name: input.name,
      email: input.email,
      phone: input.phone,
      is_member: input.is_member || activeMember,
      status,
      decided_at: status === "pending" ? null : new Date().toISOString(),
    })
    .select(REG_COLS)
    .single();
  if (error || !reg) throw new EventError("تعذّر التسجيل. حاول مرة ثانية.");
  await logAction({ actorType: "system", actorId: input.email, action: "event.registered", entity: "event_registrations", entityId: reg.id as string, after: { event: ev.id, status } });
  await sendRegistrationEmail(ev, reg as RegistrationRow, status === "pending" ? "event_registration_received" : status === "accepted" ? "event_accepted" : "event_waitlisted");
  return { status, publicToken: reg.public_token as string, already: false };
}

// ---------- admin decisions & attendance ----------

export async function decideRegistration(staff: Staff, regId: string, decision: "accepted" | "declined" | "waitlisted"): Promise<void> {
  const { data: reg } = await adminDb().from("event_registrations").select(REG_COLS).eq("id", regId).maybeSingle();
  if (!reg) throw new EventError("التسجيل غير موجود.");
  const ev = await getEvent(reg.event_id as string);
  if (!ev) throw new EventError("الفعالية غير موجودة.");
  if (reg.status === decision) return;
  if (decision === "accepted" && !hasSeat(ev, await acceptedCount(ev.id))) throw new EventError("اكتمل العدد. زد السعة أو انقل شخصاً لقائمة الانتظار أولاً.");
  const wasAccepted = reg.status === "accepted";
  await applyDecision(staff, ev, reg as RegistrationRow, decision);
  if (wasAccepted && ev.auto_accept) await fillSeatsFromQueue(staff, ev.id);
}

async function applyDecision(staff: Staff | null, ev: EventRow, reg: RegistrationRow, status: "accepted" | "declined" | "waitlisted") {
  const { error } = await adminDb()
    .from("event_registrations")
    .update({ status, decided_at: new Date().toISOString(), decided_by: staff?.userId ?? null })
    .eq("id", reg.id)
    .eq("status", reg.status);
  if (error) throw new EventError("تعذّر الحفظ.");
  await logAction({
    actorType: staff ? "user" : "system",
    actorId: staff?.userId ?? null,
    action: `event.registration_${status}`,
    entity: "event_registrations",
    entityId: reg.id,
    before: { status: reg.status },
    after: { status },
  });
  await sendRegistrationEmail(ev, reg, status === "accepted" ? "event_accepted" : status === "declined" ? "event_declined" : "event_waitlisted");
}

export async function setAttendance(staff: Staff, regId: string, present: boolean): Promise<void> {
  const { data: reg } = await adminDb().from("event_registrations").select("id, status, checked_in_at").eq("id", regId).maybeSingle();
  if (!reg) throw new EventError("التسجيل غير موجود.");
  if (reg.status !== "accepted") throw new EventError("سجّل الحضور للمقبولين فقط.");
  const value = present ? (reg.checked_in_at ?? new Date().toISOString()) : null;
  await adminDb().from("event_registrations").update({ checked_in_at: value, checked_in_by: present ? staff.userId : null }).eq("id", regId);
  await logAction({ actorType: "user", actorId: staff.userId, action: present ? "event.checked_in" : "event.check_in_undone", entity: "event_registrations", entityId: regId, after: { method: "manual" } });
}

/** QR check-in: the staff member opens /checkin/<token> by scanning the attendee's QR. */
export async function checkInByToken(staff: Staff, token: string): Promise<{ name: string; already: boolean; eventTitle: string }> {
  const found = await getRegistrationByToken("checkin_token", token);
  if (!found) throw new EventError("الرمز غير صحيح.");
  const { reg, event } = found;
  if (reg.status !== "accepted") throw new EventError(`${reg.name} غير مقبول في هذه الفعالية (الحالة: ${reg.status}).`);
  if (reg.checked_in_at) return { name: reg.name, already: true, eventTitle: event.title };
  await adminDb().from("event_registrations").update({ checked_in_at: new Date().toISOString(), checked_in_by: staff.userId }).eq("id", reg.id).is("checked_in_at", null);
  await logAction({ actorType: "user", actorId: staff.userId, action: "event.checked_in", entity: "event_registrations", entityId: reg.id, after: { method: "qr" } });
  return { name: reg.name, already: false, eventTitle: event.title };
}

// ---------- emails ----------

function icsAttachment(ev: EventRow): EmailAttachment {
  return { name: "madar-event.ics", contentBase64: Buffer.from(buildIcs(ev, eventUrl(ev)), "utf8").toString("base64") };
}

async function sendRegistrationEmail(ev: EventRow, reg: Pick<RegistrationRow, "name" | "email" | "public_token" | "checkin_token">, key: string) {
  const vars = {
    name: reg.name,
    event_title: ev.title,
    event_date: formatEventDate(ev.starts_at),
    event_place: placeLabel(ev),
    qr_url: qrImageUrl(reg.checkin_token),
  };
  const button = key === "event_declined" ? { label: "شوف الفعاليات القادمة", url: `${env.appBaseUrl()}/events` } : { label: "تذكرتك وتفاصيل الفعالية", url: ticketUrl(reg.public_token) };
  const email = await renderEmail(key, vars, button);
  await sendEmail({
    to: { email: reg.email, name: reg.name },
    ...email,
    templateKey: key,
    attachments: key === "event_accepted" || key === "event_reminder" ? [icsAttachment(ev)] : undefined,
  });
}

/** 24-hour reminders to accepted registrants. Idempotent per event (reminder_sent_at). */
export async function sendDueEventReminders(now = new Date()): Promise<number> {
  const db = adminDb();
  const { data } = await db
    .from("events")
    .select(EVENT_COLS)
    .is("reminder_sent_at", null)
    .gt("starts_at", now.toISOString())
    .lte("starts_at", new Date(now.getTime() + 24 * 3600_000).toISOString());
  let sent = 0;
  for (const raw of data ?? []) {
    const ev = asEvent(raw);
    if (!dueForReminder(ev, now)) continue;
    // Claim the event first so two instances never double-send.
    const { data: claimed } = await db.from("events").update({ reminder_sent_at: now.toISOString() }).eq("id", ev.id).is("reminder_sent_at", null).select("id");
    if (!claimed?.length) continue;
    const regs = (await listRegistrations(ev.id)).filter((r) => r.status === "accepted" && !r.reminder_sent_at);
    for (const r of regs) {
      await sendRegistrationEmail(ev, r, "event_reminder");
      await db.from("event_registrations").update({ reminder_sent_at: now.toISOString() }).eq("id", r.id);
      sent++;
    }
    await logAction({ actorType: "system", action: "event.reminders_sent", entity: "events", entityId: ev.id, after: { count: regs.length } });
  }
  return sent;
}

// ---------- certificates ----------

export async function loadCertificateTemplate(): Promise<CertificateTemplate> {
  const { data } = await adminDb().from("settings").select("value").eq("key", "certificate_template").maybeSingle();
  return normalizeTemplate(data?.value);
}

export const verifyUrl = (code: string) => `${env.appBaseUrl()}/verify/${code}`;

export type IssueResult = { issued: number; alreadyHad: number; notQualified: number; emailed: number; skippedDemo: number };

/** «إصدار الشهادات»: one certificate per qualifying attendee (accepted + checked in), emailed as a PDF. Idempotent. */
export async function issueCertificates(staff: Staff, eventId: string): Promise<IssueResult> {
  const ev = await getEvent(eventId);
  if (!ev) throw new EventError("الفعالية غير موجودة.");
  if (new Date(ev.starts_at).getTime() > Date.now()) throw new EventError("تُصدر الشهادات بعد بدء الفعالية.");
  const db = adminDb();
  const regs = await listRegistrations(eventId);
  const { data: existing } = await db.from("certificates").select("registration_id").eq("event_id", eventId);
  const have = new Set((existing ?? []).map((c) => c.registration_id as string));
  const template = await loadCertificateTemplate();
  const qualifying = regs.filter(qualifiesForCertificate);
  const res: IssueResult = { issued: 0, alreadyHad: 0, notQualified: regs.filter((r) => r.status === "accepted").length - qualifying.length, emailed: 0, skippedDemo: 0 };
  const eventDate = new Date(new Date(ev.starts_at).getTime() + 3 * 3600_000).toISOString().slice(0, 10);

  for (const r of qualifying) {
    if (have.has(r.id)) {
      res.alreadyHad++;
      continue;
    }
    const { data: serial, error: serr } = await db.rpc("next_certificate_serial");
    if (serr || !serial) throw new EventError("تعذّر إنشاء الرقم التسلسلي.");
    const { data: cert, error } = await db
      .from("certificates")
      .insert({
        serial,
        event_id: ev.id,
        registration_id: r.id,
        member_id: r.member_id,
        recipient_name: r.name,
        recipient_email: r.email,
        program_title: ev.title,
        cpd_hours: ev.cpd_hours,
        event_date: eventDate,
        template,
        is_demo: r.is_demo || ev.is_demo,
        issued_by: staff.userId,
      })
      .select("id, serial, verify_code")
      .single();
    if (error || !cert) continue; // unique registration_id: issued concurrently
    res.issued++;

    if (isDemoAddress(r.email)) {
      res.skippedDemo++;
      continue;
    }
    const pdf = await renderCertificatePdf(
      template,
      { serial: cert.serial, verify_code: cert.verify_code, recipient_name: r.name, program_title: ev.title, cpd_hours: ev.cpd_hours, event_date: eventDate, kind_label: EVENT_KINDS[ev.kind] },
      verifyUrl(cert.verify_code),
    );
    const email = await renderEmail(
      "certificate_issued",
      { name: r.name, event_title: ev.title, cpd_hours: String(ev.cpd_hours), serial: cert.serial },
      { label: "تحقق من الشهادة", url: verifyUrl(cert.verify_code) },
    );
    const sent = await sendEmail({
      to: { email: r.email, name: r.name },
      ...email,
      templateKey: "certificate_issued",
      attachments: [{ name: `certificate-${cert.serial}.pdf`, contentBase64: Buffer.from(pdf).toString("base64") }],
    });
    if (sent.status === "sent" || sent.status === "mocked") {
      res.emailed++;
      await db.from("certificates").update({ emailed_at: new Date().toISOString() }).eq("id", cert.id);
    }
  }
  await db.from("events").update({ certificates_issued_at: new Date().toISOString() }).eq("id", ev.id);
  await logAction({ actorType: "user", actorId: staff.userId, action: "certificates.issued", entity: "events", entityId: ev.id, after: res });
  return res;
}

export type CertificateRow = {
  id: string;
  serial: string;
  verify_code: string;
  event_id: string;
  member_id: string | null;
  recipient_name: string;
  recipient_email: string;
  program_title: string;
  cpd_hours: number;
  event_date: string;
  template: unknown;
  issued_at: string;
  is_demo: boolean;
};
const CERT_COLS = "id, serial, verify_code, event_id, member_id, recipient_name, recipient_email, program_title, cpd_hours, event_date, template, issued_at, is_demo";

export async function getCertificateByCode(code: string): Promise<(CertificateRow & { kind: EventRow["kind"] }) | null> {
  if (!/^[A-Z0-9]{6,16}$/.test(code)) return null;
  const { data } = await adminDb().from("certificates").select(CERT_COLS).eq("verify_code", code).maybeSingle();
  if (!data) return null;
  const { data: ev } = await adminDb().from("events").select("kind").eq("id", data.event_id).maybeSingle();
  return { ...(data as CertificateRow), cpd_hours: Number(data.cpd_hours), kind: ((ev?.kind as EventRow["kind"]) ?? "event") };
}

export async function certificatesForEvent(eventId: string): Promise<CertificateRow[]> {
  const { data } = await adminDb().from("certificates").select(CERT_COLS).eq("event_id", eventId).order("issued_at");
  return (data ?? []) as CertificateRow[];
}

export async function certificatesForMember(memberId: string): Promise<CertificateRow[]> {
  const { data } = await adminDb().from("certificates").select(CERT_COLS).eq("member_id", memberId).order("event_date", { ascending: false });
  return (data ?? []).map((c) => ({ ...(c as CertificateRow), cpd_hours: Number(c.cpd_hours) }));
}

export async function saveCertificateTemplate(staff: Staff, t: CertificateTemplate): Promise<void> {
  const before = await loadCertificateTemplate();
  const { error } = await adminDb().from("settings").upsert({ key: "certificate_template", value: t });
  if (error) throw new EventError("تعذّر حفظ القالب.");
  await logAction({ actorType: "user", actorId: staff.userId, action: "certificate_template.updated", entity: "settings", entityId: "certificate_template", before, after: t });
}
