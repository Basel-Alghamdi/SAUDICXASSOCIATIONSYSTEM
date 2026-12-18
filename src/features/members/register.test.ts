import { describe, expect, it } from "vitest";
import { KANBAN_STATUSES, REGISTER_STATUS, daysBetween, daysLeftLabel, isRegisterStatus, kanbanColumns, membersView, sanitizeSearch, searchFilter } from "./register";

describe("members register helpers", () => {
  it("labels the statuses in Arabic", () => {
    expect(REGISTER_STATUS.active.label).toBe("سارية");
    expect(REGISTER_STATUS.expiring.label).toBe("تنتهي قريباً");
    expect(REGISTER_STATUS.expired.label).toBe("منتهية");
    expect(isRegisterStatus("expiring")).toBe(true);
    expect(isRegisterStatus("x")).toBe(false);
  });

  it("sanitizes search text so it cannot break the filter", () => {
    expect(sanitizeSearch("  نورة, (admin)%_ ")).toBe("نورة admin");
    expect(sanitizeSearch(undefined)).toBe("");
    expect(searchFilter("")).toBeNull();
    expect(searchFilter("CX-1001")).toBe(
      "holder_name.ilike.*CX-1001*,holder_email.ilike.*CX-1001*,holder_phone.ilike.*CX-1001*,membership_number.ilike.*CX-1001*,city.ilike.*CX-1001*",
    );
  });

  it("computes days left", () => {
    expect(daysBetween("2026-12-18", "2027-01-17")).toBe(30);
    expect(daysBetween("2026-12-18", "2026-12-08")).toBe(-10);
    expect(daysLeftLabel(30)).toBe("متبقٍ 30 يوم");
    expect(daysLeftLabel(0)).toBe("تنتهي اليوم");
    expect(daysLeftLabel(-10)).toBe("انتهت منذ 10 يوم");
  });
});

describe("members kanban view", () => {
  it("defaults to the table and only switches on view=kanban", () => {
    expect(membersView(undefined)).toBe("table");
    expect(membersView("x")).toBe("table");
    expect(membersView("kanban")).toBe("kanban");
  });

  it("shows a column per status, or only the filtered status", () => {
    expect(kanbanColumns(undefined)).toEqual(["active", "expiring", "expired", "pending"]);
    expect(kanbanColumns(undefined)).toEqual(KANBAN_STATUSES);
    expect(kanbanColumns("expired")).toEqual(["expired"]);
    for (const s of KANBAN_STATUSES) expect(REGISTER_STATUS[s].label).toMatch(/[؀-ۿ]/);
  });
});
