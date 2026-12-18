import { describe, expect, it, vi } from "vitest";
import { PAGES, isTopic, listText, topicAllowed } from "./lookup";
import { createVoiceTools } from "./tools";

function fakeFetch(routes: Record<string, { status: number; body: unknown }>) {
  return vi.fn(async (url: string, init?: RequestInit) => {
    const r = routes[`${init?.method ?? "GET"} ${url}`];
    if (!r) throw new Error(`unexpected ${init?.method ?? "GET"} ${url}`);
    return new Response(JSON.stringify(r.body), { status: r.status });
  }) as unknown as typeof fetch;
}

describe("what «مدار» may read", () => {
  it("members data only for admin, finance and board", () => {
    expect(topicAllowed("admin", "members")).toBe(true);
    expect(topicAllowed("board", "risk")).toBe(true);
    expect(topicAllowed("staff_volunteer", "members")).toBe(false);
    expect(topicAllowed("tech_reviewer", "overview")).toBe(false);
  });
  it("team, events and plans for every staff role", () => {
    for (const t of ["team", "events", "plans"] as const) expect(topicAllowed("staff_volunteer", t)).toBe(true);
  });
  it("campaigns and the activity log for admins only", () => {
    expect(topicAllowed("board", "campaigns")).toBe(false);
    expect(topicAllowed("finance", "activity")).toBe(false);
    expect(topicAllowed("admin", "activity")).toBe(true);
  });
  it("rejects unknown topics, including prototype keys", () => {
    expect(isTopic("team")).toBe(true);
    expect(isTopic("constructor")).toBe(false);
    expect(isTopic(null)).toBe(false);
  });
  it("caps lists and says how many more", () => {
    expect(listText(["أ", "ب", "ج"], 2)).toBe("أ\nب\nو1 غيرهم.");
    expect(listText([], 5, "لا شيء")).toBe("لا شيء");
  });
});

describe("«مدار» tools: lookup, open_page, contact_member", () => {
  it("lookup passes the topic and query and returns the text", async () => {
    const f = fakeFetch({ "GET /api/agent/lookup?topic=team&q=%D9%85%D8%AC%D9%84%D8%B3": { status: 200, body: { text: "مجلس الإدارة (1): سارة" } } });
    expect(await createVoiceTools({ fetch: f, navigate: vi.fn() }).lookup({ topic: "team", query: "مجلس" })).toBe("مجلس الإدارة (1): سارة");
  });
  it("lookup explains a missing permission in Arabic", async () => {
    const f = fakeFetch({ "GET /api/agent/lookup?topic=members&q=": { status: 403, body: { error: "هذه المعلومات ليست ضمن صلاحياتك." } } });
    expect(await createVoiceTools({ fetch: f, navigate: vi.fn() }).lookup({ topic: "members" })).toBe("هذه المعلومات ليست ضمن صلاحياتك.");
  });
  it("open_page navigates only to known pages", async () => {
    const navigate = vi.fn();
    const tools = createVoiceTools({ fetch: vi.fn() as unknown as typeof fetch, navigate });
    expect(await tools.open_page({ page: "monitoring" })).toBe("فتحت صفحة «مراقبة الأعضاء».");
    expect(navigate).toHaveBeenCalledWith(PAGES.monitoring[0]);
    expect(await tools.open_page({ page: "https://evil.example" })).toMatch(/غير معروفة/);
    expect(navigate).toHaveBeenCalledTimes(1);
  });
  it("contact_member previews first and only sends after confirmation", async () => {
    const calls: unknown[] = [];
    const f = vi.fn(async (_url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      calls.push(body);
      return new Response(JSON.stringify(body.confirmed ? { result: "أُرسلت دعوة «ورشة» إلى نورة." } : { preview: true, membership_id: "m1", name: "نورة", event: "ورشة" }));
    }) as unknown as typeof fetch;
    const tools = createVoiceTools({ fetch: f, navigate: vi.fn() });
    expect(await tools.contact_member({ member: "نورة", kind: "invite", confirmed: true })).toMatch(/لم يُرسل شيء بعد/);
    expect(await tools.contact_member({ member: "نورة", kind: "invite", confirmed: true })).toBe("تم. أُرسلت دعوة «ورشة» إلى نورة.");
    expect(calls).toEqual([
      expect.objectContaining({ confirmed: false }),
      expect.objectContaining({ confirmed: true, membership_id: "m1" }),
    ]);
  });
});
