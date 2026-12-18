// Pure helpers for the «مدار» chat page (unit-tested).
import type { Role } from "@/lib/auth";

export type ChatLine = { role: "user" | "agent"; text: string };

/**
 * When a new session starts mid-chat (typed chat resumed, or a voice call started), the agent gets the
 * last part of the conversation as background context, so it doesn't lose track. Empty when there is none.
 */
export function historyContext(lines: ChatLine[], max = 12, maxChars = 2500): string {
  if (!lines.length) return "";
  let out = lines
    .slice(-max)
    .map((l) => `${l.role === "user" ? "المستخدم" : "مدار"}: ${l.text}`)
    .join("\n");
  if (out.length > maxChars) out = out.slice(out.length - maxChars);
  return `هذه بقية محادثة سابقة مع نفس المستخدم في هذه الصفحة، كمرجع فقط (لا تعيد الترحيب):\n${out}`;
}

/** Starter prompts on the empty chat, matching what the user's role can do. */
export function suggestionsFor(role: Role): string[] {
  const all = ["وش طلباتي؟", "أبغى أطلب تعديل على المنصة", "وش الفعاليات القادمة؟", "مين أعضاء مجلس الإدارة؟"];
  if (role === "admin") return ["وش وضع الجمعية اليوم؟", "مين الأعضاء المعرضين للمغادرة؟", "وش الطلبات اللي تنتظر اعتمادي؟", "أرسل إيميل لكل الأعضاء الفاعلين", "أبغى أطلب تعديل على المنصة", "وش الفعاليات القادمة؟"];
  if (role === "finance" || role === "board") return ["وش وضع الجمعية اليوم؟", "كم الإيرادات هذه السنة؟", "مين الأعضاء المعرضين للمغادرة؟", ...all.slice(2)];
  return all;
}

/** Text to read aloud: no list markers or symbols, at most ~900 characters (whole sentences). */
export function speakable(text: string, max = 900): string {
  let s = text
    .replace(/[*_#`>|]/g, " ")
    .replace(/^\s*[-•]\s*/gm, "")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{2,}/g, "\n")
    .trim();
  if (s.length > max) {
    const cut = s.slice(0, max);
    const end = Math.max(cut.lastIndexOf("."), cut.lastIndexOf("؟"), cut.lastIndexOf("\n"), cut.lastIndexOf("!"));
    s = end > max / 2 ? cut.slice(0, end + 1) : cut;
  }
  return s;
}

/** «مدار» sometimes answers with light markdown: split a line into plain and **bold** parts, and turn "- " into "• ". */
export function richParts(text: string): { bold: boolean; text: string }[] {
  const clean = text.replace(/^\s*[-*]\s+/gm, "• ").replace(/^#{1,6}\s+/gm, "");
  const parts: { bold: boolean; text: string }[] = [];
  const re = /\*\*(.+?)\*\*/g;
  let last = 0;
  for (let m = re.exec(clean); m; m = re.exec(clean)) {
    if (m.index > last) parts.push({ bold: false, text: clean.slice(last, m.index) });
    parts.push({ bold: true, text: m[1] });
    last = m.index + m[0].length;
  }
  if (last < clean.length) parts.push({ bold: false, text: clean.slice(last) });
  return parts;
}
