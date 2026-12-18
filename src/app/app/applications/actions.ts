"use server";

import { revalidatePath } from "next/cache";
import { getCurrentStaff } from "@/lib/auth";
import {
  JourneyError,
  approveApplication,
  boardApproveApplication,
  confirmManualPayment,
  rejectApplication,
  runRenewalReminders,
  type ReminderRun,
} from "@/features/membership/service";
import { normalizeDigits } from "@/features/tickets/triage";

export type Result = { ok: true; message?: string } | { ok: false; error: string };

const fail = (e: unknown): Result => {
  if (e instanceof JourneyError) return { ok: false, error: e.userMessage };
  console.error("[applications]", e);
  return { ok: false, error: "حدث خطأ غير متوقع، حاول مرة أخرى." };
};

async function run(id: string, fn: () => Promise<unknown>, message: string): Promise<Result> {
  try {
    await fn();
    revalidatePath(`/app/applications/${id}`);
    revalidatePath("/app/applications");
    revalidatePath("/app/members");
    return { ok: true, message };
  } catch (e) {
    return fail(e);
  }
}

export async function approveApplicationAction(id: string, agreedAmount: string): Promise<Result> {
  const staff = await getCurrentStaff();
  if (!staff) return { ok: false, error: "انتهت الجلسة." };
  const n = agreedAmount ? Number(normalizeDigits(agreedAmount).replace(/[^\d.]/g, "")) : null;
  return run(id, () => approveApplication(staff, id, n), "تمت الموافقة.");
}

export async function boardApproveAction(id: string): Promise<Result> {
  const staff = await getCurrentStaff();
  if (!staff) return { ok: false, error: "انتهت الجلسة." };
  return run(id, () => boardApproveApplication(staff, id), "تم تسجيل موافقة المجلس.");
}

export async function rejectApplicationAction(id: string, reason: string): Promise<Result> {
  const staff = await getCurrentStaff();
  if (!staff) return { ok: false, error: "انتهت الجلسة." };
  return run(id, () => rejectApplication(staff, id, reason), "تم الاعتذار عن الطلب.");
}

export async function confirmPaymentAction(id: string): Promise<Result> {
  const staff = await getCurrentStaff();
  if (!staff) return { ok: false, error: "انتهت الجلسة." };
  return run(id, () => confirmManualPayment(staff, id), "تم تأكيد الدفع وتفعيل العضوية.");
}

export async function runRemindersAction(): Promise<{ ok: true; run: ReminderRun } | { ok: false; error: string }> {
  const staff = await getCurrentStaff();
  if (staff?.role !== "admin") return { ok: false, error: "للمسؤولين فقط." };
  try {
    const result = await runRenewalReminders({ type: "user", id: staff.userId });
    revalidatePath("/app/members");
    return { ok: true, run: result };
  } catch (e) {
    console.error("[reminders]", e);
    return { ok: false, error: "تعذّر تشغيل التذكيرات." };
  }
}
