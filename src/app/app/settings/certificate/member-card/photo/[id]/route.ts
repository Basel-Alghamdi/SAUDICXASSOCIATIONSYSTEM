import { getCurrentStaff } from "@/lib/auth";
import { adminDb } from "@/lib/supabase/admin";
import { MEMBER_PHOTO_BUCKET, isUuid, photoPath } from "@/features/social/memberCard";

/** The member's card photo (private bucket), same-origin so the card canvas can draw and export it. Admins only. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const staff = await getCurrentStaff();
  if (staff?.role !== "admin") return new Response(null, { status: 403 });
  const { id } = await params;
  if (!isUuid(id)) return new Response(null, { status: 404 });
  const db = adminDb();
  const { data: reg } = await db.from("membership_register").select("membership_id, member_id, organization_id").eq("membership_id", id).maybeSingle();
  if (!reg) return new Response(null, { status: 404 });
  const { data } = await db.storage.from(MEMBER_PHOTO_BUCKET).download(photoPath(reg));
  if (!data) return new Response(null, { status: 404 });
  return new Response(data, { headers: { "Content-Type": data.type || "image/jpeg", "Cache-Control": "private, no-store" } });
}
