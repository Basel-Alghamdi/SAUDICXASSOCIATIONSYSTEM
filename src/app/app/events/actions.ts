"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentStaff, type Staff } from "@/lib/auth";
import { EventFormSchema } from "@/features/events/model";
import {
  EventError,
  createEvent,
  decideRegistration,
  issueCertificates,
  saveCertificateTemplate,
  setAttendance,
  setEventFlags,
  updateEvent,
  type IssueResult,
} from "@/features/events/service";
import { TemplateSchema } from "@/features/certificates/template";

export type Result = { ok: true; message?: string } | { ok: false; error: string };
export type EventFormState = { error?: string; fieldErrors?: Record<string, string>; values?: Record<string, string> };

const fail = (e: unknown): Result => {
  if (e instanceof EventError) return { ok: false, error: e.userMessage };
  console.error("[events]", e);
  return { ok: false, error: "حدث خطأ غير متوقع، حاول مرة أخرى." };
};

async function staffOrNull(adminOnly = false): Promise<Staff | null> {
  const s = await getCurrentStaff();
  if (!s) return null;
  if (adminOnly && s.role !== "admin") return null;
  return s;
}

function readForm(fd: FormData) {
  const values: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string") values[k] = v;
  return {
    values,
    raw: {
      ...values,
      registration_open: fd.get("registration_open") === "on",
      auto_accept: fd.get("auto_accept") === "on",
    },
  };
}

export async function saveEventAction(_prev: EventFormState, fd: FormData): Promise<EventFormState> {
  const staff = await staffOrNull();
  if (!staff) return { error: "انتهت الجلسة. سجّل الدخول مرة ثانية." };
  const { values, raw } = readForm(fd);
  const parsed = EventFormSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
    return { fieldErrors, values };
  }
  const id = typeof fd.get("id") === "string" ? (fd.get("id") as string) : "";
  let target: string;
  try {
    if (id) {
      await updateEvent(staff, id, parsed.data);
      target = id;
    } else {
      target = (await createEvent(staff, parsed.data)).id;
    }
  } catch (e) {
    const r = fail(e);
    return { error: r.ok ? undefined : r.error, values };
  }
  revalidatePath("/app/events");
  redirect(`/app/events/${target}`);
}

async function run(eventId: string, fn: () => Promise<unknown>, message: string): Promise<Result> {
  try {
    await fn();
    revalidatePath(`/app/events/${eventId}`);
    revalidatePath("/app/events");
    return { ok: true, message };
  } catch (e) {
    return fail(e);
  }
}

export async function setFlagAction(eventId: string, flag: "registration_open" | "auto_accept", value: boolean): Promise<Result> {
  const staff = await staffOrNull();
  if (!staff) return { ok: false, error: "انتهت الجلسة." };
  return run(eventId, () => setEventFlags(staff, eventId, { [flag]: value }), "تم الحفظ.");
}

export async function decideAction(eventId: string, regId: string, decision: "accepted" | "declined" | "waitlisted"): Promise<Result> {
  const staff = await staffOrNull();
  if (!staff) return { ok: false, error: "انتهت الجلسة." };
  const msg = { accepted: "تم القبول وأُرسل التأكيد.", declined: "تم الاعتذار وأُبلغ الشخص.", waitlisted: "نُقل لقائمة الانتظار." }[decision];
  return run(eventId, () => decideRegistration(staff, regId, decision), msg);
}

export async function attendanceAction(eventId: string, regId: string, present: boolean): Promise<Result> {
  const staff = await staffOrNull();
  if (!staff) return { ok: false, error: "انتهت الجلسة." };
  return run(eventId, () => setAttendance(staff, regId, present), present ? "تم تسجيل الحضور." : "أُلغي تسجيل الحضور.");
}

export async function issueCertificatesAction(eventId: string): Promise<Result & { result?: IssueResult }> {
  const staff = await staffOrNull(true);
  if (!staff) return { ok: false, error: "إصدار الشهادات للمسؤول فقط." };
  try {
    const result = await issueCertificates(staff, eventId);
    revalidatePath(`/app/events/${eventId}`);
    const parts = [`صدرت ${result.issued} شهادة`];
    if (result.alreadyHad) parts.push(`${result.alreadyHad} صادرة مسبقاً`);
    if (result.skippedDemo) parts.push(`${result.skippedDemo} لعناوين تجريبية لم تُرسل`);
    if (result.notQualified) parts.push(`${result.notQualified} لم يحضروا`);
    return { ok: true, message: parts.join(" · ") + ".", result };
  } catch (e) {
    return fail(e);
  }
}

export async function saveTemplateAction(raw: Record<string, string>): Promise<Result> {
  const staff = await staffOrNull(true);
  if (!staff) return { ok: false, error: "تعديل القالب للمسؤول فقط." };
  const parsed = TemplateSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "تحقق من الحقول." };
  try {
    await saveCertificateTemplate(staff, parsed.data);
    revalidatePath("/app/settings/certificate");
    return { ok: true, message: "تم حفظ قالب الشهادة." };
  } catch (e) {
    return fail(e);
  }
}
