import { describe, expect, it } from "vitest";
import { createMemberTools } from "./tools";

type Call = { url: string; body: Record<string, unknown> | null };

function fakeFetch(answers: Record<string, { status?: number; body: Record<string, unknown> }>) {
  const calls: Call[] = [];
  const f = (async (url: string, init?: RequestInit) => {
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null;
    calls.push({ url, body });
    const key = body?.action ? `${url}#${body.action}` : url;
    const a = answers[key] ?? { status: 404, body: { error: "not found" } };
    return new Response(JSON.stringify(a.body), { status: a.status ?? 200 });
  }) as unknown as typeof fetch;
  return { f, calls };
}

describe("members' «مدار» tools", () => {
  it("verifies by email code before reading the member's own record", async () => {
    const { f, calls } = fakeFetch({
      "/api/member/verify#start": { body: { challenge: "CH", message: "وصله رمز.", demoCode: "123456", demoNote: "عضو تجريبي." } },
      "/api/member/verify#confirm": { body: { ok: true, name: "نورة" } },
      "/api/member/me": { body: { text: "عضوية سفير سارية." } },
    });
    const tools = createMemberTools({ fetch: f, navigate: () => {} });
    expect(await tools.m_verify_code({ code: "123456" })).toMatch(/m_verify_start/);
    expect(await tools.m_verify_start({ email: "n@example.com" })).toMatch(/رمز التحقق التجريبي هو 123456/);
    expect(await tools.m_verify_code({ code: "123456" })).toMatch(/تم التحقق \(نورة\)/);
    expect(calls.find((c) => c.body?.action === "confirm")?.body).toEqual({ action: "confirm", code: "123456", challenge: "CH" });
    expect(await tools.m_my_membership()).toBe("عضوية سفير سارية.");
  });

  it("asks to verify when the session is missing or expired", async () => {
    const { f } = fakeFetch({ "/api/member/me": { status: 401, body: { error: "not_verified" } } });
    expect(await createMemberTools({ fetch: f, navigate: () => {} }).m_my_membership()).toMatch(/m_verify_start/);
  });

  it("reads public info, plans by default", async () => {
    const { f, calls } = fakeFetch({ "/api/member/info?topic=plans": { body: { text: "- منتسب: 250 ريال" } } });
    expect(await createMemberTools({ fetch: f, navigate: () => {} }).m_info({})).toBe("- منتسب: 250 ريال");
    expect(calls[0].url).toBe("/api/member/info?topic=plans");
  });

  it("has no staff tools", () => {
    const names = Object.keys(createMemberTools({ fetch: fetch, navigate: () => {} }));
    expect(names.sort()).toEqual(["m_info", "m_my_membership", "m_open", "m_verify_code", "m_verify_start", "ui_click", "ui_fill", "ui_read"]);
  });
});
