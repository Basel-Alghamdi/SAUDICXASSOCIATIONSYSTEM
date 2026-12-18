import { describe, expect, it } from "vitest";
import { isNeutralPage, pageNote, pageOf } from "./pageContext";

describe("which page a request is about", () => {
  it("maps a real member page to its route", () => {
    expect(pageOf("/app/members/0c7f4a8e-1234-4bcd-9abc-1234567890ab")?.route).toBe("/app/members/[id]");
    expect(pageOf("/app/members")?.route).toBe("/app/members");
    expect(pageOf("/app/members?status=active")?.route).toBe("/app/members");
  });
  it("ignores unknown and public paths", () => {
    expect(pageOf("/app/nope/here/too")).toBeNull();
    expect(pageOf("/events")).toBeNull();
    expect(pageOf(null)).toBeNull();
  });
  it("writes a note only for known, non-neutral pages", () => {
    expect(pageNote("/app/members/[id]")).toContain("/app/members/[id]");
    expect(pageNote("/app/tickets/new")).toBe("");
    expect(pageNote("/app")).toBe("");
    expect(pageNote("/app/<script>")).toBe("");
    expect(isNeutralPage("/app/tickets/new")).toBe(true);
  });
});
