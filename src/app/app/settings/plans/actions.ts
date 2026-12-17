"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentStaff } from "@/lib/auth";
import { adminDb } from "@/lib/supabase/admin";
import { logAction } from "@/lib/audit";
import { normalizeDigits } from "@/features/tickets/triage";

export type PlanSaveState = { ok?: boolean; error?: string; savedAt?: number };

const PlanForm = z.object({
  id: z.string().uuid(),
  name_ar: z.string().trim().min(1, "اسم الخطة مطلوب").max(100),
  price_sar: z.number().min(0).max(10_000_000).nullable(),
  duration_months: z.number().int().min(1).max(120),
  benefits: z.array(z.string().trim().min(1).max(300)).max(30),
  active: z.boolean(),
  requires_review: z.boolean(),
  requires_board_approval: z.boolean(),
});

export async function savePlan(_prev: PlanSaveState, formData: FormData): Promise<PlanSaveState> {
  const staff = await getCurrentStaff();
  if (staff?.role !== "admin") return { error: "هذا الإجراء للمسؤولين فقط." };

  const priceRaw = normalizeDigits(String(formData.get("price_sar") ?? "")).trim();
  const parsed = PlanForm.safeParse({
    id: formData.get("id"),
    name_ar: formData.get("name_ar"),
    price_sar: priceRaw === "" ? null : Number(priceRaw),
    duration_months: Number(normalizeDigits(String(formData.get("duration_months") ?? "12"))),
    benefits: String(formData.get("benefits") ?? "").split("\n").map((s) => s.trim()).filter(Boolean),
    active: formData.get("active") === "on",
    requires_review: formData.get("requires_review") === "on",
    requires_board_approval: formData.get("requires_board_approval") === "on",
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "تحقق من القيم المدخلة." };
  const { id, ...patch } = parsed.data;

  const db = adminDb();
  const { data: before } = await db.from("membership_plans").select("*").eq("id", id).single();
  if (!before) return { error: "الخطة غير موجودة." };
  const { data: after, error } = await db.from("membership_plans").update(patch).eq("id", id).select("*").single();
  if (error) return { error: "تعذّر الحفظ، حاول مرة أخرى." };

  await logAction({
    actorType: "user",
    actorId: staff.userId,
    action: "membership_plan.updated",
    entity: "membership_plans",
    entityId: id,
    before,
    after,
    approvedBy: staff.userId,
  });
  revalidatePath("/app/settings/plans");
  return { ok: true, savedAt: Date.now() };
}
