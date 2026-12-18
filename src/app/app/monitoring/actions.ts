"use server";

import { revalidatePath } from "next/cache";
import { getCurrentStaff, canSeeMembers } from "@/lib/auth";
import { MonitoringError, inviteToNextEvent, refreshRisks, sendPersonalEmail } from "@/features/monitoring/service";
import { getI18n } from "@/lib/i18n/server";

export type Result = { ok: true; message: string } | { ok: false; error: string };

async function guard() {
  const s = await getCurrentStaff();
  return s && canSeeMembers(s) ? s : null;
}
const fail = (e: unknown): Result => {
  if (e instanceof MonitoringError) return { ok: false, error: e.userMessage };
  console.error("[monitoring]", e);
  return { ok: false, error: "حدث خطأ غير متوقع، حاول مرة أخرى." };
};

export async function inviteAction(membershipId: string): Promise<Result> {
  const s = await guard();
  if (!s) return { ok: false, error: "انتهت الجلسة." };
  try {
    return { ok: true, message: await inviteToNextEvent(s, membershipId) };
  } catch (e) {
    return fail(e);
  }
}

export async function personalEmailAction(membershipId: string, subject: string, body: string): Promise<Result> {
  const s = await guard();
  if (!s) return { ok: false, error: "انتهت الجلسة." };
  try {
    return { ok: true, message: await sendPersonalEmail(s, membershipId, subject, body) };
  } catch (e) {
    return fail(e);
  }
}

export async function recomputeAction(): Promise<Result> {
  const s = await guard();
  if (!s) return { ok: false, error: "انتهت الجلسة." };
  try {
    const r = await refreshRisks();
    revalidatePath("/app/monitoring");
    const { t } = await getI18n();
    const vars = { high: r.high, medium: r.medium, alerted: r.alerted };
    return { ok: true, message: r.alerted ? t("تم الحساب: {high} مرتفع، {medium} متوسط، وأُرسل تنبيه عن {alerted}.", vars) : t("تم الحساب: {high} مرتفع، {medium} متوسط.", vars) };
  } catch (e) {
    return fail(e);
  }
}
