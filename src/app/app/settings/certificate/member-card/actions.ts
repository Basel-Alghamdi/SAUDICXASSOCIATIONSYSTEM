"use server";

import { revalidatePath } from "next/cache";
import { getCurrentStaff } from "@/lib/auth";
import { adminDb } from "@/lib/supabase/admin";
import { logAction } from "@/lib/audit";
import { CARD_DESIGN_NAMES } from "@/features/social/card";
import { MEMBER_CARD_ISSUED, MEMBER_PHOTO_BUCKET, MEMBER_PHOTO_UPLOADED, isUuid, parseIssueChoice, photoError, photoPath } from "@/features/social/memberCard";

export type MemberCardResult = { ok: true } | { ok: false; error: string };
const PAGE = "/app/settings/certificate/member-card";

async function holder(membershipId: string) {
  const { data } = await adminDb()
    .from("membership_register")
    .select("membership_id, member_id, organization_id, holder_name, membership_number, plan_name_ar")
    .eq("membership_id", membershipId)
    .maybeSingle();
  return data;
}

/** Stores the member's photo for their card (replaces the previous one). Member records themselves are not changed. */
export async function uploadMemberPhoto(membershipId: string, formData: FormData): Promise<MemberCardResult> {
  const staff = await getCurrentStaff();
  if (staff?.role !== "admin") return { ok: false, error: "هذا الإجراء للمسؤولين فقط." };
  if (!isUuid(membershipId)) return { ok: false, error: "العضو غير موجود." };
  const raw = formData.get("photo");
  const file = raw instanceof File ? raw : null;
  const bad = photoError(file);
  if (bad || !file) return { ok: false, error: bad ?? "اختر صورة أولاً." };
  const reg = await holder(membershipId);
  if (!reg) return { ok: false, error: "العضو غير موجود." };

  const path = photoPath(reg);
  const { error } = await adminDb().storage.from(MEMBER_PHOTO_BUCKET).upload(path, file, { contentType: file.type, upsert: true });
  if (error) return { ok: false, error: "تعذّر رفع الصورة، حاول مرة أخرى." };
  await logAction({
    actorType: "user",
    actorId: staff.userId,
    action: MEMBER_PHOTO_UPLOADED,
    entity: "memberships",
    entityId: membershipId,
    after: { path, type: file.type, size: file.size },
  });
  revalidatePath(PAGE);
  return { ok: true };
}

/** Records that a card was issued for this member (design, message, honorific) in audit_log. */
export async function issueMemberCard(membershipId: string, choice: unknown): Promise<MemberCardResult> {
  const staff = await getCurrentStaff();
  if (staff?.role !== "admin") return { ok: false, error: "هذا الإجراء للمسؤولين فقط." };
  const c = parseIssueChoice(choice);
  if (!isUuid(membershipId) || !c) return { ok: false, error: "تحقق من اختيارك وحاول مرة أخرى." };
  const reg = await holder(membershipId);
  if (!reg) return { ok: false, error: "العضو غير موجود." };

  await logAction({
    actorType: "user",
    actorId: staff.userId,
    action: MEMBER_CARD_ISSUED,
    entity: "memberships",
    entityId: membershipId,
    after: {
      design: c.design,
      design_name: CARD_DESIGN_NAMES[c.design],
      message: c.message,
      honorific: c.honorific,
      holder_name: reg.holder_name,
      membership_number: reg.membership_number,
      plan: reg.plan_name_ar,
    },
  });
  revalidatePath(PAGE);
  revalidatePath(`/app/members/${membershipId}`);
  return { ok: true };
}
