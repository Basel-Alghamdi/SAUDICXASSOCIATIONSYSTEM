import { z } from "zod";

// The ONLY changes that can be applied instantly after approval, with no code.
export const SettingsChangeSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("update_plan_price"),
    plan_code: z.string().min(1),
    new_price_sar: z.number().finite().min(0).max(10_000_000),
  }),
  z.object({
    action: z.literal("update_plan_benefits"),
    plan_code: z.string().min(1),
    benefits: z.array(z.string().min(1).max(300)).min(1).max(30),
  }),
  z.object({
    action: z.literal("toggle_plan_active"),
    plan_code: z.string().min(1),
    active: z.boolean(),
  }),
  z.object({
    action: z.literal("update_message_template"),
    template_key: z.string().min(1),
    subject_ar: z.string().min(1).max(300).optional(),
    body_ar: z.string().min(1).max(20_000).optional(),
  }).refine((v) => v.subject_ar !== undefined || v.body_ar !== undefined, "nothing to change"),
]);
export type SettingsChange = z.infer<typeof SettingsChangeSchema>;

export const SETTINGS_ACTIONS = [
  "update_plan_price",
  "update_plan_benefits",
  "toggle_plan_active",
  "update_message_template",
] as const;

/** Flat shape the AI returns (structured outputs handle flat nullable fields most reliably). */
export type FlatSettingsChange = {
  action: (typeof SETTINGS_ACTIONS)[number];
  plan_code?: string | null;
  new_price_sar?: number | null;
  benefits?: string[] | null;
  active?: boolean | null;
  template_key?: string | null;
  subject_ar?: string | null;
  body_ar?: string | null;
};

export type KnownTargets = { planCodes: string[]; templateKeys: string[] };

/**
 * Turns the AI's flat proposal into a validated whitelist change, or null if it is not
 * exactly one of the allowed actions on a plan/template that actually exists.
 */
export function normalizeSettingsChange(
  flat: FlatSettingsChange | null | undefined,
  known: KnownTargets,
): SettingsChange | null {
  if (!flat) return null;
  const nn = <T>(v: T | null | undefined) => (v === null ? undefined : v);
  const candidate = {
    action: flat.action,
    plan_code: nn(flat.plan_code)?.toUpperCase(),
    new_price_sar: nn(flat.new_price_sar),
    benefits: nn(flat.benefits),
    active: nn(flat.active),
    template_key: nn(flat.template_key),
    subject_ar: nn(flat.subject_ar),
    body_ar: nn(flat.body_ar),
  };
  const parsed = SettingsChangeSchema.safeParse(candidate);
  if (!parsed.success) return null;
  const change = parsed.data;
  if ("plan_code" in change && !known.planCodes.includes(change.plan_code)) return null;
  if (change.action === "update_message_template" && !known.templateKeys.includes(change.template_key)) return null;
  return change;
}

/** Plain-Arabic description of a settings change, for the audit log and emails. */
export function describeSettingsChange(c: SettingsChange, planName?: string): string {
  const plan = planName ?? ("plan_code" in c ? c.plan_code : "");
  switch (c.action) {
    case "update_plan_price":
      return `تغيير سعر عضوية «${plan}» إلى ${c.new_price_sar.toLocaleString("ar-SA")} ريال`;
    case "update_plan_benefits":
      return `تحديث مزايا عضوية «${plan}»`;
    case "toggle_plan_active":
      return c.active ? `تفعيل عضوية «${plan}»` : `إيقاف عضوية «${plan}»`;
    case "update_message_template":
      return `تعديل نص الرسالة «${c.template_key}»`;
  }
}
