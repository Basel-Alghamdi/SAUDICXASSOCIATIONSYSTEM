"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentStaff } from "@/lib/auth";
import { CampaignSchema, SegmentSchema } from "@/features/campaigns/model";
import {
  CampaignError,
  audienceSummary,
  cancelCampaign,
  createAnnouncement,
  createCampaign,
  createFollowUp,
  launchCampaign,
  setAnnouncementActive,
  testSend,
} from "@/features/campaigns/service";

export type Result = { ok: true; message: string } | { ok: false; error: string };

async function admin() {
  const s = await getCurrentStaff();
  return s && s.role === "admin" ? s : null;
}
const fail = (e: unknown): Result => {
  if (e instanceof CampaignError) return { ok: false, error: e.userMessage };
  console.error("[campaigns]", e);
  return { ok: false, error: "حدث خطأ غير متوقع، حاول مرة أخرى." };
};

export async function audienceAction(raw: unknown): Promise<{ total: number; real: number; demo: number } | { error: string }> {
  if (!(await admin())) return { error: "للمسؤول فقط." };
  const seg = SegmentSchema.safeParse(raw);
  if (!seg.success) return { error: seg.error.issues[0]?.message ?? "اختر الشريحة" };
  return audienceSummary(seg.data);
}

export type ComposeState = { error?: string; fieldErrors?: Record<string, string> };
export async function createCampaignAction(raw: unknown): Promise<ComposeState> {
  const s = await admin();
  if (!s) return { error: "للمسؤول فقط." };
  const parsed = CampaignSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
    return { fieldErrors };
  }
  let id: string;
  try {
    id = await createCampaign(s, parsed.data);
  } catch (e) {
    const r = fail(e);
    return { error: r.ok ? undefined : r.error };
  }
  redirect(`/app/campaigns/${id}`);
}

async function run(path: string, fn: () => Promise<string | void>, fallback = "تم."): Promise<Result> {
  try {
    const msg = await fn();
    revalidatePath(path);
    revalidatePath("/app/campaigns");
    return { ok: true, message: msg || fallback };
  } catch (e) {
    return fail(e);
  }
}

export async function testSendAction(id: string, to: string): Promise<Result> {
  const s = await admin();
  if (!s) return { ok: false, error: "للمسؤول فقط." };
  return run(`/app/campaigns/${id}`, () => testSend(s, id, to));
}

export async function launchAction(id: string, confirmedCount: number, scheduleAt: string | null): Promise<Result> {
  const s = await admin();
  if (!s) return { ok: false, error: "للمسؤول فقط." };
  return run(`/app/campaigns/${id}`, () => launchCampaign(s, id, confirmedCount, scheduleAt ? new Date(`${scheduleAt}:00+03:00`).toISOString() : null));
}

export async function cancelAction(id: string): Promise<Result> {
  const s = await admin();
  if (!s) return { ok: false, error: "للمسؤول فقط." };
  return run(`/app/campaigns/${id}`, () => cancelCampaign(s, id), "أُلغيت الحملة.");
}

export async function followUpAction(id: string): Promise<Result> {
  const s = await admin();
  if (!s) return { ok: false, error: "للمسؤول فقط." };
  let newId: string;
  try {
    newId = await createFollowUp(s, id);
  } catch (e) {
    return fail(e);
  }
  redirect(`/app/campaigns/${newId}`);
}

export async function announcementAction(text: string, tone: "info" | "success" | "warning", link: string, days: string): Promise<Result> {
  const s = await admin();
  if (!s) return { ok: false, error: "للمسؤول فقط." };
  return run("/app", () => createAnnouncement(s, text, tone, link.trim() || null, Number(days) || null), "نُشر الإعلان لكل مستخدمي المنصة.");
}

export async function toggleAnnouncementAction(id: string, active: boolean): Promise<Result> {
  const s = await admin();
  if (!s) return { ok: false, error: "للمسؤول فقط." };
  return run("/app", () => setAnnouncementActive(s, id, active), active ? "فُعّل الإعلان." : "أُوقف الإعلان.");
}
