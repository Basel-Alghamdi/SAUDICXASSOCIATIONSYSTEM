import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MAX_PHOTO_BYTES, MEMBER_CARD_ISSUED, MEMBER_PHOTO_BUCKET, isUuid, parseIssueChoice, photoError, photoPath } from "./memberCard";

const src = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const ID = "3f2b8c1e-1d2a-4b5c-8d9e-0a1b2c3d4e5f";

describe("member card photos", () => {
  it("keys the photo by the person, then the organization, then the membership", () => {
    expect(photoPath({ membership_id: "ms", member_id: "m", organization_id: "o" })).toBe("m/photo");
    expect(photoPath({ membership_id: "ms", member_id: null, organization_id: "o" })).toBe("o/photo");
    expect(photoPath({ membership_id: "ms" })).toBe("ms/photo");
  });

  it("accepts JPG/PNG/WebP up to 5 MB and explains anything else in Arabic", () => {
    expect(photoError({ type: "image/jpeg", size: 1000 })).toBeNull();
    expect(photoError({ type: "image/webp", size: MAX_PHOTO_BYTES })).toBeNull();
    expect(photoError(null)).toBe("اختر صورة أولاً.");
    expect(photoError({ type: "image/png", size: 0 })).toBe("اختر صورة أولاً.");
    expect(photoError({ type: "image/gif", size: 10 })).toMatch(/JPG/);
    expect(photoError({ type: "image/svg+xml", size: 10 })).toMatch(/JPG/);
    expect(photoError({ type: "image/png", size: MAX_PHOTO_BYTES + 1 })).toMatch(/5 ميجابايت/);
  });

  it("stores photos in a private bucket created by an additive migration", () => {
    const sql = src("../../../supabase/migrations/0009_member_photos.sql");
    expect(sql).toContain(`'${MEMBER_PHOTO_BUCKET}', '${MEMBER_PHOTO_BUCKET}', false`);
    expect(sql).not.toMatch(/\b(drop|truncate|delete|update|alter)\b/i);
  });
});

describe("issuing a card", () => {
  it("only accepts known designs, messages and honorifics", () => {
    expect(parseIssueChoice({ design: "indigo", message: "welcome", honorific: "" })).toEqual({ design: "indigo", message: "welcome", honorific: "" });
    expect(parseIssueChoice({ design: "official", message: "proud" })).toEqual({ design: "official", message: "proud", honorific: "" });
    expect(parseIssueChoice({ design: "official", message: "proud", honorific: "الدكتورة" })?.honorific).toBe("الدكتورة");
    expect(parseIssueChoice({ design: "neon", message: "welcome", honorific: "" })).toBeNull();
    expect(parseIssueChoice({ design: "light", message: "hi", honorific: "" })).toBeNull();
    expect(parseIssueChoice({ design: "light", message: "welcome", honorific: "<b>" })).toBeNull();
    expect(parseIssueChoice(null)).toBeNull();
  });

  it("checks ids", () => {
    expect(isUuid(ID)).toBe(true);
    expect(isUuid("1 or 1=1")).toBe(false);
    expect(isUuid(undefined)).toBe(false);
  });

  it("is admin-only and recorded in audit_log without changing member records", () => {
    const actions = src("../../app/app/settings/certificate/member-card/actions.ts");
    expect(actions.match(/staff\?\.role !== "admin"/g)).toHaveLength(2);
    expect(actions).toContain("action: MEMBER_CARD_ISSUED");
    expect(actions).toContain("logAction");
    expect(actions).not.toMatch(/\.from\("members"\)|\.update\(|\.delete\(/);
    expect(MEMBER_CARD_ISSUED).toBe("member_card.issued");
    expect(src("../../app/app/settings/certificate/member-card/page.tsx")).toContain("requireAdmin(");
    expect(src("../../app/app/settings/certificate/member-card/photo/[id]/route.ts")).toContain('staff?.role !== "admin"');
  });
});

describe("«قالب المنتسب» page placement", () => {
  it("is linked from the certificate template page and the settings navigation", () => {
    expect(src("../../app/app/settings/certificate/TemplateEditor.tsx")).toContain('href="/app/settings/certificate/member-card"');
    expect(src("../../app/app/layout.tsx")).toContain('href: "/app/settings/certificate/member-card", label: "قالب المنتسب"');
    expect(src("../../app/app/settings/certificate/member-card/page.tsx")).toContain('title: t("قالب المنتسب")');
  });

  it("the member details page no longer has the card studio, only a link to the new page", () => {
    const member = src("../../app/app/members/[id]/page.tsx");
    expect(member).not.toContain("ShareCardStudio");
    expect(member).toContain("/app/settings/certificate/member-card?m=");
  });

  it("the page shows the member's stored photo, a placeholder note without one, and the issue action", () => {
    const page = src("../../app/app/settings/certificate/member-card/page.tsx");
    expect(page).toContain("photoUrl={photoUrl}");
    expect(page).toContain("onIssue={issueMemberCard.bind(null, reg.membership_id)}");
    expect(page).toContain("ما فيه صورة لهذا العضو");
  });
});
