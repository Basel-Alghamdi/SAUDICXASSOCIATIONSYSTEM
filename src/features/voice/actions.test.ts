import { describe, expect, it, vi } from "vitest";
import { EMAIL_RE, approvalBlocker, daysOf, isAction, isAudience, toneOf } from "./actionsModel";
import { createVoiceTools } from "./tools";

describe("«مدار» action helpers", () => {
  it("knows the groups it can email", () => {
    expect(isAudience("all_active")).toBe(true);
    expect(isAudience("non_actors")).toBe(false);
    expect(isAudience("__proto__")).toBe(false);
  });
  it("recognises email addresses", () => {
    expect(EMAIL_RE.test("noura@example.com")).toBe(true);
    expect(EMAIL_RE.test("نورة")).toBe(false);
    expect(EMAIL_RE.test("a@b.c, x@y.com")).toBe(false);
  });
  it("clamps announcement days and tones", () => {
    expect(daysOf(7)).toBe(7);
    expect(daysOf(500)).toBe(60);
    expect(daysOf(0)).toBeNull();
    expect(daysOf("x")).toBeNull();
    expect(toneOf("warning")).toBe("warning");
    expect(toneOf("loud")).toBe("info");
  });
  it("sends negotiated-price approvals to the application page", () => {
    expect(approvalBlocker({ negotiated: true, rawStatus: "submitted" })).toMatch(/بالاتفاق/);
    expect(approvalBlocker({ negotiated: false, rawStatus: "submitted" })).toBeNull();
    expect(approvalBlocker({ negotiated: true, rawStatus: "awaiting_board" })).toBeNull();
  });
  it("only allows known actions", () => {
    expect(isAction("campaign")).toBe(true);
    expect(isAction("delete_everything")).toBe(false);
  });
});

function recorder(reply: (body: Record<string, unknown>) => unknown, status = 200) {
  const calls: Record<string, unknown>[] = [];
  const f = vi.fn(async (_url: string, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body));
    calls.push(body);
    return new Response(JSON.stringify(reply(body)), { status });
  }) as unknown as typeof fetch;
  return { f, calls };
}

describe("«مدار» action tools", () => {
  const preview = (b: Record<string, unknown>) => (b.confirmed ? { result: "بدأ الإرسال: 2 أُرسل." } : { preview: true, count: 46, summary: "حملة إلى كل الأعضاء الفاعلين: 46 مستلم." });

  it("send_campaign previews first even if the agent says confirmed", async () => {
    const { f, calls } = recorder(preview);
    const tools = createVoiceTools({ fetch: f, navigate: vi.fn() });
    const p = { audience: "all_active", subject: "تذكير", message: "لا تنسون التجديد", confirmed: true };
    expect(await tools.send_campaign(p)).toMatch(/لم يُنفَّذ شيء بعد/);
    expect(calls[0]).toMatchObject({ action: "campaign", confirmed: false });
  });

  it("send_campaign sends after the preview, passing the count the user heard", async () => {
    const { f, calls } = recorder(preview);
    const tools = createVoiceTools({ fetch: f, navigate: vi.fn() });
    const p = { audience: "all_active", subject: "تذكير", message: "لا تنسون التجديد" };
    await tools.send_campaign(p);
    expect(await tools.send_campaign({ ...p, confirmed: true })).toBe("تم. بدأ الإرسال: 2 أُرسل.");
    expect(calls[1]).toMatchObject({ confirmed: true, confirm_count: 46 });
  });

  it("one preview allows exactly one run: a retry after a timeout must preview again", async () => {
    const { f, calls } = recorder(preview);
    const tools = createVoiceTools({ fetch: f, navigate: vi.fn() });
    const p = { audience: "all_active", subject: "تذكير", message: "لا تنسون التجديد" };
    await tools.send_campaign(p);
    await tools.send_campaign({ ...p, confirmed: true });
    expect(await tools.send_campaign({ ...p, confirmed: true })).toMatch(/لم يُنفَّذ شيء بعد/);
    expect(calls.map((c) => c.confirmed)).toEqual([false, true, false]);
  });

  it("a changed message needs a new preview", async () => {
    const { f, calls } = recorder(preview);
    const tools = createVoiceTools({ fetch: f, navigate: vi.fn() });
    await tools.send_email({ to: "نورة", subject: "شكر", message: "شكراً لحضورك" });
    await tools.send_email({ to: "نورة", subject: "شكر", message: "نص مختلف تماماً", confirmed: true });
    expect(calls[1]).toMatchObject({ confirmed: false });
  });

  it("asks for missing details without calling the server", async () => {
    const { f, calls } = recorder(preview);
    const tools = createVoiceTools({ fetch: f, navigate: vi.fn() });
    expect(await tools.send_email({ subject: "x", message: "نص طويل" })).toMatch(/لمين/);
    expect(await tools.post_announcement({ text: "" })).toMatch(/نص الإعلان/);
    expect(await tools.review_application({})).toMatch(/اسم صاحب الطلب/);
    expect(calls).toHaveLength(0);
  });

  it("passes the server's Arabic refusal through", async () => {
    const { f } = recorder(() => ({ error: "هذا الإجراء للمسؤولين فقط." }), 403);
    expect(await createVoiceTools({ fetch: f, navigate: vi.fn() }).post_announcement({ text: "اجتماع الأحد" })).toBe("هذا الإجراء للمسؤولين فقط.");
  });
});
