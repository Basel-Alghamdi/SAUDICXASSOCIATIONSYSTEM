import { describe, expect, it } from "vitest";
import { CODE_TTL_MS, SESSION_TTL_MS, checkChallenge, cleanCode, isEmail, makeChallenge, makeSession, newCode, readSession } from "./otp";
import { canonicalPath, memberPathOf } from "./pages";
import { allow } from "./rateLimit";

const S = "test-secret";

describe("member verification code", () => {
  it("accepts the right code once, before it expires, for the email it was sent to", () => {
    const now = 1_000_000;
    const ch = makeChallenge(S, " Noura@Example.com", "123456", now);
    expect(checkChallenge(S, ch, "123456", now + 1000)).toBe("noura@example.com");
    expect(checkChallenge(S, ch, "654321", now + 1000)).toBeNull();
    expect(checkChallenge(S, ch, "123456", now + CODE_TTL_MS + 1)).toBeNull();
    expect(checkChallenge("other-secret", ch, "123456", now)).toBeNull();
  });

  it("can't be forged by editing the email in the challenge", () => {
    const ch = makeChallenge(S, "a@x.sa", "111111");
    const [, mac] = ch.split(".");
    const forged = `${Buffer.from(JSON.stringify({ e: "b@x.sa", exp: Date.now() + 99999 })).toString("base64url")}.${mac}`;
    expect(checkChallenge(S, forged, "111111")).toBeNull();
  });

  it("signs sessions that expire and can't be altered", () => {
    const now = 5_000_000;
    const t = makeSession(S, "a@x.sa", now);
    expect(readSession(S, t, now + 1000)).toBe("a@x.sa");
    expect(readSession(S, t, now + SESSION_TTL_MS + 1)).toBeNull();
    expect(readSession(S, t.replace(/.$/, (c) => (c === "A" ? "B" : "A")), now)).toBeNull();
    expect(readSession(S, undefined, now)).toBeNull();
    // A code challenge is not a session.
    expect(readSession(S, makeChallenge(S, "a@x.sa", "123456", now), now)).toBeNull();
  });

  it("normalizes typed codes and checks emails", () => {
    expect(cleanCode("١٢٣ ٤٥٦")).toBe("123456");
    expect(cleanCode("12345")).toBeNull();
    expect(newCode()).toMatch(/^\d{6}$/);
    expect(isEmail("a@b.sa")).toBe(true);
    expect(isEmail("not an email")).toBe(false);
  });
});

describe("members' pages", () => {
  it("allows only public pages", () => {
    expect(memberPathOf("plans")).toBe("/join");
    expect(memberPathOf("/events/cx-workshop")).toBe("/events/cx-workshop");
    expect(memberPathOf("/join/apply/AMBASSADOR")).toBe("/join/apply/AMBASSADOR");
    for (const bad of ["/app", "/app/members", "/login", "//evil.example", "/events/../app", "https://x.sa", "/join/pay/abc"])
      expect(memberPathOf(bad), bad).toBeNull();
    expect(canonicalPath("/join/apply/ambassador")).toBe("/join/apply/AMBASSADOR");
  });
});

describe("rate limit", () => {
  it("lets max calls through per window", () => {
    const k = `t-${Math.random()}`;
    expect([1, 2, 3].map(() => allow(k, 2, 1000, 10))).toEqual([true, true, false]);
    expect(allow(k, 2, 1000, 2000)).toBe(true);
  });
});
