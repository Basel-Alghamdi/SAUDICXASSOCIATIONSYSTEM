import { describe, expect, it } from "vitest";
import { historyContext, type ChatLine } from "./chat";
import {
  MAX_CONVERSATIONS,
  MAX_LINES,
  canReuseSession,
  chatsKey,
  currentKey,
  legacyKey,
  parseChats,
  readChats,
  relativeTime,
  removeChat,
  restoreChats,
  saveLines,
  summaries,
  titleFrom,
  writeChats,
  type KV,
} from "./history";

const fake = (init: Record<string, string> = {}): KV & { data: Map<string, string> } => {
  const data = new Map(Object.entries(init));
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
};
const u = (text: string): ChatLine => ({ role: "user", text });
const a = (text: string): ChatLine => ({ role: "agent", text });

describe("«مدار» chat history", () => {
  it("titles a chat with the first thing the user asked, on one line, cut at ~60 characters", () => {
    expect(titleFrom([a("أهلاً"), u("  وش وضع\nالجمعية اليوم؟ "), u("ثاني")])).toBe("وش وضع الجمعية اليوم؟");
    const long = titleFrom([u("أ".repeat(100))]);
    expect(long.length).toBe(60);
    expect(long.endsWith("…")).toBe(true);
    expect(titleFrom([])).toBe("");
  });

  it("lists a chat from its first message, newest first, and keeps the first title", () => {
    let list = saveLines([], "c1", [], 1);
    expect(list).toEqual([]); // an empty new chat isn't listed
    list = saveLines(list, "c1", [u("أول سؤال"), a("جواب")], 10);
    list = saveLines(list, "c2", [u("سؤال ثاني")], 20);
    expect(summaries(list)).toEqual([
      { id: "c2", title: "سؤال ثاني", updatedAt: 20 },
      { id: "c1", title: "أول سؤال", updatedAt: 10 },
    ]);
    list = saveLines(list, "c1", [u("أول سؤال"), a("جواب"), u("متابعة")], 30);
    expect(list.map((c) => c.id)).toEqual(["c1", "c2"]);
    expect(list[0].title).toBe("أول سؤال");
  });

  it("doesn't move a chat to the top when it is only opened (same lines)", () => {
    const list = saveLines(saveLines([], "old", [u("قديمة")], 10), "new", [u("جديدة")], 20);
    expect(saveLines(list, "old", [u("قديمة")], 99)).toBe(list);
  });

  it("keeps at most 30 chats and 80 lines each", () => {
    let list = saveLines([], "big", Array.from({ length: 100 }, (_, i) => u(`رسالة ${i}`)), 0);
    expect(list[0].lines).toHaveLength(MAX_LINES);
    expect(list[0].lines[0].text).toBe("رسالة 20");
    for (let i = 0; i < 40; i++) list = saveLines(list, `c${i}`, [u(`سؤال ${i}`)], i + 1);
    expect(list).toHaveLength(MAX_CONVERSATIONS);
    expect(list[0].id).toBe("c39");
    expect(list.some((c) => c.id === "big")).toBe(false);
  });

  it("deletes a chat", () => {
    const list = saveLines(saveLines([], "a", [u("أ")], 1), "b", [u("ب")], 2);
    expect(removeChat(list, "a").map((c) => c.id)).toEqual(["b"]);
  });

  it("survives broken storage: bad JSON, wrong shapes, empty chats", () => {
    expect(parseChats("{not json")).toEqual([]);
    expect(parseChats(null)).toEqual([]);
    expect(parseChats('{"id":"x"}')).toEqual([]);
    const raw = JSON.stringify([
      null,
      { id: 5, lines: [u("رقم")] },
      { id: "empty", lines: [] },
      { id: "ok", title: "", updatedAt: "7", lines: [u("سليمة"), { role: "x", text: 1 }] },
    ]);
    expect(parseChats(raw)).toEqual([{ id: "ok", title: "سليمة", updatedAt: 7, lines: [u("سليمة")] }]);
  });

  it("stores each user's chats under their own key", () => {
    const local = fake();
    writeChats(local, "u1", saveLines([], "c", [u("سؤالي")], 1));
    expect(readChats(local, "u1")).toHaveLength(1);
    expect(readChats(local, "u2")).toEqual([]);
    expect(local.data.has(chatsKey("u1"))).toBe(true);
  });

  it("moves the chat from before the history into it once, and keeps it open", () => {
    const local = fake();
    const session = fake({ [legacyKey("u1")]: JSON.stringify([u("محادثة قديمة"), a("رد")]), "madar:chat": "[]" });
    const first = restoreChats(local, session, "u1", 50);
    expect(first.list).toHaveLength(1);
    expect(first.list[0]).toMatchObject({ title: "محادثة قديمة", updatedAt: 50 });
    expect(first.currentId).toBe(first.list[0].id);
    expect(session.data.has(legacyKey("u1"))).toBe(false);
    expect(session.data.has("madar:chat")).toBe(false);
    // The next load doesn't add it again.
    expect(restoreChats(local, session, "u1", 60).list).toHaveLength(1);
  });

  it("reopens the tab's chat after a reload, and starts a new one otherwise", () => {
    const local = fake();
    writeChats(local, "u1", saveLines([], "c1", [u("سؤال")], 1));
    expect(restoreChats(local, fake({ [currentKey("u1")]: "c1" }), "u1", 2).currentId).toBe("c1");
    expect(restoreChats(local, fake({ [currentKey("u1")]: "gone" }), "u1", 2).currentId).toBeNull();
    expect(restoreChats(local, fake(), "u1", 2).currentId).toBeNull();
    expect(restoreChats(local, fake({ [legacyKey("u1")]: "{broken" }), "u1", 2).list).toHaveLength(1);
  });

  it("never sends a new or reopened chat to another chat's agent session", () => {
    expect(canReuseSession(true, "c1", "c1")).toBe(true);
    expect(canReuseSession(true, "c1", "c2")).toBe(false); // switched chats: a new session, with c2's own lines
    expect(canReuseSession(true, null, "c2")).toBe(false); // the old session was ended for a new chat
    expect(canReuseSession(false, "c1", "c1")).toBe(false);
    // A new chat's first message opens its session with no earlier lines, so the agent gets no context.
    expect(historyContext([u("أول رسالة في المحادثة الجديدة")].slice(0, -1))).toBe("");
  });

  it("gives a relative date for the list", () => {
    const now = 1_000_000_000_000;
    expect(relativeTime(now - 20_000, now)).toEqual({ value: 0, unit: "second" });
    expect(relativeTime(now - 5 * 60_000, now)).toEqual({ value: -5, unit: "minute" });
    expect(relativeTime(now - 3 * 3600_000, now)).toEqual({ value: -3, unit: "hour" });
    expect(relativeTime(now - 30 * 3600_000, now)).toEqual({ value: -1, unit: "day" });
    expect(relativeTime(now - 15 * 86400_000, now)).toEqual({ value: -2, unit: "week" });
    expect(relativeTime(now - 400 * 86400_000, now)).toEqual({ value: -1, unit: "year" });
    expect(relativeTime(now + 5000, now)).toEqual({ value: 0, unit: "second" });
  });
});
