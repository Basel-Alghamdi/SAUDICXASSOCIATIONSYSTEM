// The «مدار» conversation history (pure, unit-tested): the chats a user had on this device, newest first.
import type { ChatLine } from "./chat";

export type Conversation = { id: string; title: string; updatedAt: number; lines: ChatLine[] };
export type ConversationSummary = Pick<Conversation, "id" | "title" | "updatedAt">;
/** The bits of localStorage / sessionStorage the store needs (a Map-backed fake in the tests). */
export type KV = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export const MAX_CONVERSATIONS = 30;
export const MAX_LINES = 80;
export const TITLE_CHARS = 60;

/** Per user, so a shared laptop never shows someone else's chats. */
export const chatsKey = (userId: string) => `madar:chats:${userId}`;
/** The chat open in this browser tab (a reload keeps it; a new tab starts a new chat). */
export const currentKey = (userId: string) => `madar:current:${userId}`;
/** Before the history: one chat per tab, its lines in sessionStorage. Moved into the history once. */
export const legacyKey = (userId: string) => `madar:chat:${userId}`;

export const newChatId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

const isLine = (l: unknown): l is ChatLine =>
  !!l && typeof l === "object" && ((l as ChatLine).role === "user" || (l as ChatLine).role === "agent") && typeof (l as ChatLine).text === "string";

function parseLines(raw: unknown): ChatLine[] {
  return Array.isArray(raw) ? raw.filter(isLine).slice(-MAX_LINES) : [];
}

const newestFirst = (list: Conversation[]) => [...list].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, MAX_CONVERSATIONS);

/** The title is the first thing the user asked, on one line, cut at ~60 characters. */
export function titleFrom(lines: ChatLine[]): string {
  const first = lines.find((l) => l.role === "user")?.text.replace(/\s+/g, " ").trim() ?? "";
  return first.length > TITLE_CHARS ? `${first.slice(0, TITLE_CHARS - 1).trimEnd()}…` : first;
}

/** Reads a stored history; anything broken (bad JSON, wrong shape) is skipped instead of throwing. */
export function parseChats(raw: string | null): Conversation[] {
  let data: unknown;
  try {
    data = JSON.parse(raw ?? "[]");
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  const list: Conversation[] = [];
  for (const c of data) {
    if (!c || typeof c !== "object" || typeof c.id !== "string") continue;
    const lines = parseLines(c.lines);
    if (!lines.length) continue;
    list.push({ id: c.id, title: typeof c.title === "string" && c.title ? c.title : titleFrom(lines), updatedAt: Number(c.updatedAt) || 0, lines });
  }
  return newestFirst(list);
}

export const summaries = (list: Conversation[]): ConversationSummary[] => list.map(({ id, title, updatedAt }) => ({ id, title, updatedAt }));

/**
 * Saves a chat's lines. A chat is listed from its first message (an empty new chat isn't); a changed chat moves to
 * the top, an unchanged one keeps its place (opening an old chat doesn't make it the newest).
 */
export function saveLines(list: Conversation[], id: string, lines: ChatLine[], now: number): Conversation[] {
  const kept = lines.slice(-MAX_LINES);
  const old = list.find((c) => c.id === id);
  if (!kept.length) return list;
  if (old && JSON.stringify(old.lines) === JSON.stringify(kept)) return list;
  const next: Conversation = { id, title: old?.title || titleFrom(kept), updatedAt: now, lines: kept };
  return [next, ...list.filter((c) => c.id !== id)].slice(0, MAX_CONVERSATIONS);
}

export const removeChat = (list: Conversation[], id: string) => list.filter((c) => c.id !== id);

export const readChats = (local: KV, userId: string) => parseChats(local.getItem(chatsKey(userId)));

export function writeChats(local: KV, userId: string, list: Conversation[]) {
  local.setItem(chatsKey(userId), JSON.stringify(list));
}

/**
 * On page load: the history, and the chat this tab had open (null = start a new one). A chat from before the
 * history (sessionStorage) is moved into it once, and stays the open chat.
 */
export function restoreChats(local: KV, session: KV, userId: string, now: number): { list: Conversation[]; currentId: string | null } {
  let list = readChats(local, userId);
  let legacy: ChatLine[] = [];
  try {
    legacy = parseLines(JSON.parse(session.getItem(legacyKey(userId)) ?? "[]"));
  } catch {}
  session.removeItem(legacyKey(userId));
  session.removeItem("madar:chat"); // the oldest, unscoped key
  if (legacy.length) {
    const id = newChatId();
    list = saveLines(list, id, legacy, now);
    writeChats(local, userId, list);
    return { list, currentId: id };
  }
  const saved = session.getItem(currentKey(userId));
  return { list, currentId: saved && list.some((c) => c.id === saved) ? saved : null };
}

/**
 * The agent remembers everything said in its session. A message goes straight to the live session only when that
 * session was started for the chat on screen; otherwise a new session starts and gets that chat's own earlier lines
 * (none for a new chat), so a new or reopened chat never carries another chat's context.
 */
export const canReuseSession = (connected: boolean, sessionChat: string | null, currentChat: string) => connected && sessionChat === currentChat;

/** "5 minutes ago" for the list, as a value and unit for Intl.RelativeTimeFormat (numeric: "auto"). */
export function relativeTime(then: number, now: number): { value: number; unit: Intl.RelativeTimeFormatUnit } {
  const s = Math.max(0, (now - then) / 1000);
  if (s < 60) return { value: 0, unit: "second" };
  const steps: [Intl.RelativeTimeFormatUnit, number][] = [["minute", 60], ["hour", 24], ["day", 7], ["week", 4.35], ["month", 12], ["year", Infinity]];
  let v = s / 60;
  for (const [unit, size] of steps) {
    if (v < size) return { value: -Math.floor(v), unit };
    v /= size;
  }
  return { value: -Math.floor(v), unit: "year" };
}
