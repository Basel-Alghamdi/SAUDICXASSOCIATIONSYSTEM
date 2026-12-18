import { describe, expect, it, vi } from "vitest";
import { createVoiceTools } from "./tools";

function fakeFetch(routes: Record<string, { status: number; body: unknown }>) {
  return vi.fn(async (url: string, init?: RequestInit) => {
    const key = `${init?.method ?? "GET"} ${url}`;
    const r = routes[key];
    if (!r) throw new Error(`unexpected ${key}`);
    return new Response(JSON.stringify(r.body), { status: r.status });
  }) as unknown as typeof fetch;
}

describe("voice client tools", () => {
  it("creates a request through our API with channel=voice and reports number + label", async () => {
    const f = fakeFetch({ "POST /api/tickets": { status: 201, body: { id: "x", number: "T-0012", label: "بانتظار الاعتماد" } } });
    const onCreated = vi.fn();
    const tools = createVoiceTools({ fetch: f, navigate: vi.fn(), onCreated });
    const out = await tools.create_change_request({ title: "فلتر", description: "أبغى أضيف فلتر حسب نوع العضوية في صفحة الأعضاء" });
    expect(out).toBe("تم إرسال الطلب برقم T-0012. حالته: بانتظار الاعتماد.");
    expect(onCreated).toHaveBeenCalledWith("T-0012");
    const body = JSON.parse((f as unknown as ReturnType<typeof vi.fn>).mock.calls[0][1].body);
    expect(body.channel).toBe("voice");
  });

  it("passes the daily-limit message through", async () => {
    const f = fakeFetch({ "POST /api/tickets": { status: 429, body: { error: "وصلت للحد اليومي (5 طلبات)." } } });
    const out = await createVoiceTools({ fetch: f, navigate: vi.fn() }).create_change_request({ description: "طلب طويل بما يكفي" });
    expect(out).toContain("وصلت للحد اليومي");
  });

  it("refuses vague requests without calling the API", async () => {
    const f = vi.fn() as unknown as typeof fetch;
    expect(await createVoiceTools({ fetch: f, navigate: vi.fn() }).create_change_request({ description: "هلا" })).toMatch(/غير واضح/);
    expect(f).not.toHaveBeenCalled();
  });

  it("reads my requests with user-facing labels", async () => {
    const f = fakeFetch({ "GET /api/tickets/mine": { status: 200, body: [{ number: "T-0004", title: "سعر السفير", label: "تم الانتهاء" }] } });
    expect(await createVoiceTools({ fetch: f, navigate: vi.fn() }).get_my_requests()).toBe("T-0004: سعر السفير — تم الانتهاء");
  });

  it("returns the admin-only message on 403 for non-admins", async () => {
    const f = fakeFetch({ "GET /api/tickets/pending": { status: 403, body: { error: "هذه القائمة للمسؤولين فقط." } } });
    expect(await createVoiceTools({ fetch: f, navigate: vi.fn() }).get_pending_approvals()).toBe("هذه القائمة للمسؤولين فقط.");
  });

  it("lists pending approvals for admins", async () => {
    const f = fakeFetch({ "GET /api/tickets/pending": { status: 200, body: [{ number: "T-0009", title: "فلتر", requester: "نورة", summary: "بيتضاف فلتر." }] } });
    expect(await createVoiceTools({ fetch: f, navigate: vi.fn() }).get_pending_approvals()).toBe("1) T-0009: فلتر — من نورة. بيتضاف فلتر.");
  });

  it("opens a ticket by number (never approves)", async () => {
    const f = fakeFetch({ "GET /api/tickets/by-number/9": { status: 200, body: { id: "abc" } } });
    const navigate = vi.fn();
    expect(await createVoiceTools({ fetch: f, navigate }).open_ticket({ number: "T-0009" })).toBe("فتحت الطلب على الشاشة.");
    expect(navigate).toHaveBeenCalledWith("/app/tickets/abc");
  });

  it("handles network errors without throwing", async () => {
    const f = vi.fn(async () => { throw new Error("offline"); }) as unknown as typeof fetch;
    expect(await createVoiceTools({ fetch: f, navigate: vi.fn() }).get_my_requests()).toBe("تعذّر جلب الطلبات الآن.");
  });
});
