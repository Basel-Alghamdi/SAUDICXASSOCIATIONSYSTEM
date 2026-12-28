import { z } from "zod";
import { normalizeDigits } from "@/features/tickets/triage";

/** A new membership plan, as entered by an admin on /app/settings/plans. Maps 1:1 to membership_plans columns. */
export const NewPlanSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, "رمز الخطة مطلوب")
    .max(40, "رمز الخطة طويل")
    .transform((s) => s.toUpperCase())
    .pipe(z.string().regex(/^[A-Z0-9_-]+$/, "رمز الخطة بالأحرف الإنجليزية والأرقام فقط")),
  name_ar: z.string().trim().min(1, "اسم الخطة مطلوب").max(100, "اسم الخطة طويل"),
  name_en: z.string().trim().max(100, "الاسم بالإنجليزية طويل"),
  kind: z.enum(["individual", "organization"], { error: "نوع الخطة مطلوب" }),
  price_sar: z.number({ error: "السعر يجب أن يكون رقمًا" }).min(0, "السعر لا يمكن أن يكون سالبًا").max(10_000_000).nullable(),
  duration_months: z.number({ error: "المدة يجب أن تكون رقمًا" }).int("المدة يجب أن تكون رقمًا صحيحًا").min(1, "المدة شهر واحد على الأقل").max(120),
  benefits: z.array(z.string().trim().min(1).max(300)).max(30),
  requires_review: z.boolean(),
  requires_board_approval: z.boolean(),
  active: z.boolean(),
  sort: z.number({ error: "الترتيب يجب أن يكون رقمًا" }).int().min(0).max(100_000),
});

export type NewPlan = z.infer<typeof NewPlanSchema>;

const num = (v: FormDataEntryValue | null, fallback: number | null): number | null => {
  const s = normalizeDigits(String(v ?? "")).trim();
  return s === "" ? fallback : Number(s);
};

/** Read and validate the add-plan form. Returns the first Arabic error message on failure. */
export function parseNewPlan(formData: FormData): { ok: true; data: NewPlan } | { ok: false; error: string } {
  const parsed = NewPlanSchema.safeParse({
    code: String(formData.get("code") ?? ""),
    name_ar: String(formData.get("name_ar") ?? ""),
    name_en: String(formData.get("name_en") ?? ""),
    kind: formData.get("kind") || undefined,
    price_sar: num(formData.get("price_sar"), null),
    duration_months: num(formData.get("duration_months"), 12),
    benefits: String(formData.get("benefits") ?? "").split("\n").map((s) => s.trim()).filter(Boolean),
    requires_review: formData.get("requires_review") === "on",
    requires_board_approval: formData.get("requires_board_approval") === "on",
    active: formData.get("active") === "on",
    sort: num(formData.get("sort"), 0),
  });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "تحقق من القيم المدخلة." };
  // name_en is NOT NULL in the table: fall back to the code when left empty.
  return { ok: true, data: { ...parsed.data, name_en: parsed.data.name_en || parsed.data.code } };
}
