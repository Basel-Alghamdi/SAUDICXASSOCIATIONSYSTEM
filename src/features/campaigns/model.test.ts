import { describe, expect, it } from "vitest";
import { CampaignSchema, confirmationMatches, dedupeRecipients, planBatch, remainingAllowance, statsOf } from "./model";

const isDemo = (e: string) => /@example\.(com|org|net)$|@madar\.demo$/i.test(e);

describe("campaigns", () => {
  it("validates segments and CTA", () => {
    const base = { subject: "دعوة الملتقى", body: "أهلاً بكم في الملتقى", segment: { type: "all_active" } };
    expect(CampaignSchema.safeParse(base).success).toBe(true);
    expect(CampaignSchema.safeParse({ ...base, segment: { type: "event_attendees" } }).success).toBe(false);
    expect(CampaignSchema.safeParse({ ...base, segment: { type: "plan", plan_code: "AMBASSADOR" } }).success).toBe(true);
    expect(CampaignSchema.safeParse({ ...base, cta_url: "javascript:alert(1)", cta_label: "x" }).success).toBe(false);
    expect(CampaignSchema.safeParse({ ...base, cta_url: "https://madar.example", cta_label: "" }).success).toBe(false);
  });
  it("dedupes addresses case-insensitively and drops invalid ones", () => {
    const r = dedupeRecipients([
      { email: "A@x.com", name: "a", member_id: null },
      { email: "a@x.com", name: "dup", member_id: null },
      { email: "nope", name: "bad", member_id: null },
      { email: "b@x.com", name: "b", member_id: "m" },
    ]);
    expect(r.map((x) => x.email)).toEqual(["a@x.com", "b@x.com"]);
  });
  it("never sends to demo addresses and respects the daily allowance", () => {
    const q = [{ email: "m1@example.com" }, { email: "real1@gmail.com" }, { email: "real2@gmail.com" }, { email: "x@madar.demo" }, { email: "real3@gmail.com" }];
    const p = planBatch(q, 2, isDemo);
    expect(p.demo.map((r) => r.email)).toEqual(["m1@example.com", "x@madar.demo"]);
    expect(p.send.map((r) => r.email)).toEqual(["real1@gmail.com", "real2@gmail.com"]);
    expect(p.defer.map((r) => r.email)).toEqual(["real3@gmail.com"]);
  });
  it("keeps headroom for transactional emails", () => {
    expect(remainingAllowance(300, 0)).toBe(280);
    expect(remainingAllowance(300, 290)).toBe(0);
  });
  it("requires the confirmed count to match", () => {
    expect(confirmationMatches(197, 197)).toBe(true);
    expect(confirmationMatches(197, 196)).toBe(false);
    expect(confirmationMatches(0, 0)).toBe(false);
  });
  it("summarises recipient rows", () => {
    expect(statsOf([{ status: "sent", clicked_at: "x" }, { status: "demo", clicked_at: null }, { status: "deferred", clicked_at: null }])).toEqual({ recipients: 3, sent: 1, demo: 1, failed: 0, deferred: 1, queued: 0, clicked: 1 });
  });
});
