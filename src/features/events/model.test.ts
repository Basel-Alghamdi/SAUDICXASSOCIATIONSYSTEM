import { describe, expect, it } from "vitest";
import {
  EventFormSchema,
  RegistrationSchema,
  attendanceRate,
  buildIcs,
  dueForReminder,
  eventColumns,
  initialStatus,
  isoToRiyadhLocal,
  qualifiesForCertificate,
  registrationBlocker,
  riyadhLocalToIso,
  seatsLeft,
} from "./model";

const form = {
  kind: "workshop",
  title: "ورشة قياس رضا العملاء",
  description: "",
  date: "2026-12-20",
  time: "18:30",
  duration_hours: "3",
  mode: "in_person",
  location: "الرياض",
  online_url: "",
  capacity: "٤٠",
  cpd_hours: "3",
  registration_open: true,
  audience: "public",
  auto_accept: true,
};

describe("event form", () => {
  it("parses Arabic digits and builds Riyadh times", () => {
    const f = EventFormSchema.parse(form);
    expect(f.capacity).toBe(40);
    const c = eventColumns(f);
    expect(c.starts_at).toBe("2026-12-20T15:30:00.000Z");
    expect(c.ends_at).toBe("2026-12-20T18:30:00.000Z");
    expect(c.online_url).toBeNull();
  });
  it("needs a place for in-person and a link for online", () => {
    expect(EventFormSchema.safeParse({ ...form, location: "" }).success).toBe(false);
    expect(EventFormSchema.safeParse({ ...form, mode: "online", online_url: "" }).success).toBe(false);
    expect(EventFormSchema.safeParse({ ...form, mode: "online", online_url: "https://meet.example.com/x" }).success).toBe(true);
  });
  it("empty capacity means unlimited", () => {
    expect(EventFormSchema.parse({ ...form, capacity: "" }).capacity).toBeNull();
  });
  it("round-trips Riyadh local time", () => {
    expect(isoToRiyadhLocal(riyadhLocalToIso("2026-01-05", "09:15")!)).toEqual({ date: "2026-01-05", time: "09:15" });
  });
});

describe("registration", () => {
  it("normalises phone and email", () => {
    const r = RegistrationSchema.parse({ name: "سارة", email: " Sara@Example.com ", phone: "+966 55 123 4567", is_member: false });
    expect(r.email).toBe("sara@example.com");
    expect(r.phone).toBe("0551234567");
    expect(RegistrationSchema.parse({ name: "سارة", email: "s@x.co", phone: "", is_member: true }).phone).toBeNull();
  });
  it("manual events start pending; auto-accept fills seats then waitlists", () => {
    expect(initialStatus({ auto_accept: false, capacity: 10 }, 0)).toBe("pending");
    expect(initialStatus({ auto_accept: true, capacity: 2 }, 1)).toBe("accepted");
    expect(initialStatus({ auto_accept: true, capacity: 2 }, 2)).toBe("waitlisted");
    expect(initialStatus({ auto_accept: true, capacity: null }, 500)).toBe("accepted");
    expect(seatsLeft({ capacity: 5 }, 7)).toBe(0);
  });
  it("blocks closed or started events", () => {
    const now = new Date("2026-12-18T10:00:00Z");
    expect(registrationBlocker({ registration_open: false, starts_at: "2026-12-30T10:00:00Z" }, now)).toContain("مغلق");
    expect(registrationBlocker({ registration_open: true, starts_at: "2026-12-17T10:00:00Z" }, now)).toContain("انتهى");
    expect(registrationBlocker({ registration_open: true, starts_at: "2026-12-30T10:00:00Z" }, now)).toBeNull();
  });
});

describe("attendance, reminders, certificates", () => {
  it("attendance rate", () => {
    expect(attendanceRate(0, 0)).toBeNull();
    expect(attendanceRate(40, 31)).toBe(78);
    expect(attendanceRate(10, 12)).toBe(100);
  });
  it("reminder window is the 24 hours before the start, once", () => {
    const now = new Date("2026-12-18T10:00:00Z");
    expect(dueForReminder({ starts_at: "2026-12-19T09:00:00Z", reminder_sent_at: null }, now)).toBe(true);
    expect(dueForReminder({ starts_at: "2026-12-19T11:00:00Z", reminder_sent_at: null }, now)).toBe(false);
    expect(dueForReminder({ starts_at: "2026-12-19T09:00:00Z", reminder_sent_at: "2026-12-18T09:00:00Z" }, now)).toBe(false);
    expect(dueForReminder({ starts_at: "2026-12-18T09:00:00Z", reminder_sent_at: null }, now)).toBe(false);
  });
  it("only accepted + checked-in attendees qualify", () => {
    expect(qualifiesForCertificate({ status: "accepted", checked_in_at: "2026-01-01T00:00:00Z" })).toBe(true);
    expect(qualifiesForCertificate({ status: "accepted", checked_in_at: null })).toBe(false);
    expect(qualifiesForCertificate({ status: "waitlisted", checked_in_at: "2026-01-01T00:00:00Z" })).toBe(false);
  });
  it("builds a valid .ics", () => {
    const ics = buildIcs(
      { id: "e1", title: "ورشة; القياس, ١", description: "سطر\nثاني", starts_at: "2026-12-20T15:30:00.000Z", ends_at: "2026-12-20T18:30:00.000Z", mode: "in_person", location: "الرياض", online_url: null },
      "https://madar.example/events/abc",
      new Date("2026-12-18T00:00:00Z"),
    );
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain("DTSTART:20261220T153000Z");
    expect(ics).toContain("DTEND:20261220T183000Z");
    expect(ics).toContain("SUMMARY:ورشة\\; القياس\\, ١");
    expect(ics).toContain("DESCRIPTION:سطر\\nثاني");
    expect(ics.trimEnd().endsWith("END:VCALENDAR")).toBe(true);
  });
});
