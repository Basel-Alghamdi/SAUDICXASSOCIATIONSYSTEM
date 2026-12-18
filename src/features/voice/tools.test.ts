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

  it("create_event never creates without confirmed=true", async () => {
    const f = fakeFetch({ "POST /api/agent/events": { status: 200, body: { id: "e1", title: "ورشة", date: "الأحد" } } });
    const navigate = vi.fn();
    const tools = createVoiceTools({ fetch: f, navigate });
    const first = await tools.create_event({ title: "ورشة الرضا", date: "2026-12-28", location: "الرياض" });
    expect(first).toContain("لم يُنشأ شيء بعد");
    expect(f).not.toHaveBeenCalled();
    const second = await tools.create_event({ title: "ورشة الرضا", date: "2026-12-28", location: "الرياض", confirmed: true });
    expect(second).toContain("تم إنشاء");
    expect(JSON.parse((f as unknown as ReturnType<typeof vi.fn>).mock.calls[0][1].body).confirmed).toBe(true);
    expect(navigate).toHaveBeenCalledWith("/app/events/e1");
  });

  it("answers «how many attended X»", async () => {
    const f = fakeFetch({ "GET /api/agent/events?q=%D9%88%D8%B1%D8%B4%D8%A9%20%D8%A7%D9%84%D8%B1%D8%B6%D8%A7": { status: 200, body: [{ id: "e1", title: "ورشة قياس رضا العملاء", kind: "ورشة عمل", date: "1 مارس", past: true, registered: 40, accepted: 36, attended: 28, rate: 78 }] } });
    const out = await createVoiceTools({ fetch: f, navigate: vi.fn() }).event_attendance({ event_name: "ورشة الرضا" });
    expect(out).toBe("«ورشة قياس رضا العملاء» (1 مارس): حضر 28 من 36 مقبول، نسبة الحضور 78٪.");
  });

  it("email_event_attendees previews the count first and sends only after confirmation, with that count", async () => {
    const q = "GET /api/agent/events?q=%D8%A7%D9%84%D9%88%D8%B1%D8%B4%D8%A9";
    const calls: unknown[] = [];
    const f = vi.fn(async (url: string, init?: RequestInit) => {
      const key = `${init?.method ?? "GET"} ${url}`;
      if (key === q) return new Response(JSON.stringify([{ id: "e1", title: "الورشة", past: true }]));
      const body = JSON.parse(String(init?.body ?? "{}"));
      calls.push(body);
      if (body.confirm_count === undefined) return new Response(JSON.stringify({ preview: true, total: 30, real: 2, demo: 28 }));
      return new Response(JSON.stringify({ sent: true, result: "بدأ الإرسال: 2 أُرسل، 28 تجريبي لم يُرسل." }));
    }) as unknown as typeof fetch;
    const tools = createVoiceTools({ fetch: f, navigate: vi.fn() });
    const preview = await tools.email_event_attendees({ event_name: "الورشة", message: "شكراً لحضوركم" , confirmed: true });
    expect(preview).toContain("لم يُرسل شيء بعد");
    expect(preview).toContain("30 شخص");
    const sent = await tools.email_event_attendees({ event_name: "الورشة", message: "شكراً لحضوركم", confirmed: true });
    expect(sent).toContain("بدأ الإرسال");
    expect(calls.at(-1)).toMatchObject({ confirm_count: 30 });
  });
});
