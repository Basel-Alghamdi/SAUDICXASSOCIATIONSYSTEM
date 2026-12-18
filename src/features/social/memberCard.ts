// «قالب المنتسب» (/app/settings/certificate/member-card): where member photos live and what an issued card records.
// Pure; unit-tested.
import { CARD_DESIGNS, CARD_MESSAGES, HONORIFICS, type CardDesign, type CardMessage, type Honorific } from "./card";

/** Private storage bucket (supabase/migrations/0009_member_photos.sql); read and written by server code only. */
export const MEMBER_PHOTO_BUCKET = "member-photos";
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

/** audit_log actions (entity «memberships», entity_id = the membership). */
export const MEMBER_CARD_ISSUED = "member_card.issued";
export const MEMBER_PHOTO_UPLOADED = "member_photo.uploaded";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID_RE.test(v);

type Holder = { membership_id: string; member_id?: string | null; organization_id?: string | null };

/** The photo belongs to the person (or organization), so it survives renewals; falls back to the membership. */
export function photoPath(r: Holder): string {
  return `${r.member_id ?? r.organization_id ?? r.membership_id}/photo`;
}

/** Arabic error for an unusable photo file, or null when it can be stored. */
export function photoError(file: { type: string; size: number } | null | undefined): string | null {
  if (!file || file.size === 0) return "اختر صورة أولاً.";
  if (!(PHOTO_TYPES as readonly string[]).includes(file.type)) return "الصورة لازم تكون JPG أو PNG أو WebP.";
  if (file.size > MAX_PHOTO_BYTES) return "حجم الصورة أكبر من 5 ميجابايت.";
  return null;
}

export type IssueChoice = { design: CardDesign; message: CardMessage; honorific: Honorific };

/** Validates what the studio sends when a card is issued (the values come from the browser). */
export function parseIssueChoice(v: unknown): IssueChoice | null {
  if (!v || typeof v !== "object") return null;
  const { design, message, honorific } = v as Record<string, unknown>;
  if (!(CARD_DESIGNS as readonly unknown[]).includes(design)) return null;
  if (!(CARD_MESSAGES as readonly unknown[]).includes(message)) return null;
  if (!(HONORIFICS as readonly unknown[]).includes(honorific ?? "")) return null;
  return { design: design as CardDesign, message: message as CardMessage, honorific: (honorific ?? "") as Honorific };
}
