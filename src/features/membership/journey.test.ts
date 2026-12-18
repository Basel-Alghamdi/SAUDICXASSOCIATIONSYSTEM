import { describe, expect, it } from "vitest";
import {
  IndividualApplicationSchema,
  OrganizationApplicationSchema,
  addMonthsIso,
  amountDue,
  applicantOf,
  journeyStep,
  newPeriod,
  renewalEnd,
  shouldRemind,
  statusAfterReview,
} from "./journey";

const individual = {
  full_name: "نورة القحطاني",
  email: "Noura@Example.com ",
  phone: "٠٥٥١٢٣٤٥٦٧",
  city: "الرياض",
  job_title: "مديرة تجربة العملاء",
  employer: "شركة مثال",
  sector: "مصرفي ومالي",
  cx_experience: "٤–٧ سنوات",
  agree: true,
};

describe("application form", () => {
  it("accepts and normalizes an individual application", () => {
    const r = IndividualApplicationSchema.safeParse(individual);
    expect(r.success).toBe(true);
    expect(r.data?.email).toBe("noura@example.com");
    expect(r.data?.phone).toBe("0551234567");
  });

  it("normalizes +966 phones and rejects bad ones", () => {
    expect(IndividualApplicationSchema.safeParse({ ...individual, phone: "+966 55 123 4567" }).data?.phone).toBe("0551234567");
    const bad = IndividualApplicationSchema.safeParse({ ...individual, phone: "12345" });
    expect(bad.success).toBe(false);
    expect(bad.error?.issues[0].message).toMatch(/الجوال/);
  });

  it("requires agreeing to the terms", () => {
    expect(IndividualApplicationSchema.safeParse({ ...individual, agree: false }).success).toBe(false);
  });

  it("validates organizations (10-digit CR, Arabic digits ok)", () => {
    const org = {
      org_name: "شركة رحلة", cr_number: "١٠١٠١٢٣٤٥٦", sector: "اتصالات وتقنية", city: "جدة", employees: "٥٠–٢٤٩",
      contact_name: "خالد", contact_title: "مدير", email: "k@x.sa", phone: "0501234567", agree: true,
    };
    const r = OrganizationApplicationSchema.safeParse(org);
    expect(r.success).toBe(true);
    expect(r.data?.cr_number).toBe("1010123456");
    expect(applicantOf("organization", r.data!)).toEqual({ name: "خالد", org: "شركة رحلة", email: "k@x.sa", phone: "0501234567" });
    expect(OrganizationApplicationSchema.safeParse({ ...org, cr_number: "123" }).success).toBe(false);
  });
});

describe("journey rules", () => {
  it("uses the agreed amount for by-agreement plans", () => {
    expect(amountDue(700, null)).toBe(700);
    expect(amountDue(null, 150000)).toBe(150000);
    expect(amountDue(null, null)).toBeNull();
  });

  it("requires board approval only where the plan says so", () => {
    expect(statusAfterReview(true, false)).toBe("awaiting_board");
    expect(statusAfterReview(true, true)).toBe("awaiting_payment");
    expect(statusAfterReview(false, false)).toBe("awaiting_payment");
  });

  it("maps statuses to the applicant's progress line", () => {
    expect(journeyStep("submitted")).toBe(1);
    expect(journeyStep("awaiting_payment")).toBe(2);
    expect(journeyStep("completed")).toBe(4);
  });

  it("computes membership periods", () => {
    expect(newPeriod("2026-12-18", 12)).toEqual({ starts_at: "2026-12-18", ends_at: "2027-12-17" });
    expect(addMonthsIso("2026-01-31", 1)).toBe("2026-02-28");
    expect(renewalEnd("2026-12-18", "2027-01-10", 12)).toBe("2028-01-10"); // early renewal keeps remaining days
    expect(renewalEnd("2026-12-18", "2026-11-01", 12)).toBe("2027-12-18"); // expired: from today
  });
});

describe("renewal reminders", () => {
  const base = { today: "2026-12-18", status: "active", lastReminderAt: null };
  it("reminds within 30 days of expiry", () => {
    expect(shouldRemind({ ...base, endsAt: "2027-01-10" })).toBe(true);
    expect(shouldRemind({ ...base, endsAt: "2027-02-20" })).toBe(false);
    expect(shouldRemind({ ...base, endsAt: "2026-12-01" })).toBe(false);
    expect(shouldRemind({ ...base, endsAt: "2027-01-10", status: "expired" })).toBe(false);
  });
  it("repeats at most every 14 days", () => {
    expect(shouldRemind({ ...base, endsAt: "2027-01-10", lastReminderAt: "2026-12-10T09:00:00Z" })).toBe(false);
    expect(shouldRemind({ ...base, endsAt: "2027-01-10", lastReminderAt: "2026-12-01T09:00:00Z" })).toBe(true);
  });
});
