// «مدار» on screen: the pure part of the page driver (no DOM). Matching what the agent says to what the page
// shows, deciding which buttons change data, and the typing rhythm. Unit-tested.

/** Arabic/English text folded for matching: no diacritics or tatweel, one form of alef/yaa/taa marbuta, no punctuation. */
export function fold(s: string): string {
  return s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0670\u0640]/g, "") // harakat, dagger alef, tatweel
    .replace(/[إأآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/\([^)]*\)/g, " ") // «(اختياري)», «(ساعات)»
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

const words = (s: string) => fold(s).split(" ").filter((w) => w.length > 1 || /\d/.test(w));
/** The Arabic definite article and «و» in front of a word don't make it a different word. */
const stem = (w: string) => w.replace(/^(و?ال|و)(?=..)/, "");

/** 0..1: how well `query` (what the agent said) names `label` (what the page shows). */
export function matchScore(query: string, label: string): number {
  const q = fold(query);
  const l = fold(label);
  if (!q || !l) return 0;
  if (q === l) return 1;
  const fullL = fold(label.replace(/[()]/g, " "));
  if (q === fullL) return 0.98;
  if (l.startsWith(q) || q.startsWith(l)) return 0.9;
  if (l.includes(q) || q.includes(l)) return 0.8;
  const qs = words(query).map(stem);
  const ls = new Set(words(label.replace(/[()]/g, " ")).map(stem));
  if (!qs.length || !ls.size) return 0;
  const hit = qs.filter((w) => ls.has(w)).length;
  return hit ? 0.3 + 0.4 * (hit / Math.max(qs.length, ls.size)) : 0;
}

/** Best match above `min`; null when nothing fits or two candidates fit equally well (ambiguous). */
export function bestMatch<T>(query: string, items: T[], labelOf: (t: T) => string[], min = 0.45): T | null {
  let best: T | null = null;
  let top = 0;
  let tie = false;
  for (const it of items) {
    const s = Math.max(0, ...labelOf(it).map((l) => matchScore(query, l)));
    if (s > top + 1e-9) {
      best = it;
      top = s;
      tie = false;
    } else if (s > 0 && Math.abs(s - top) < 1e-9) tie = true;
  }
  return top >= min && !(tie && top < 1) ? best : null;
}

// Buttons whose press saves, sends or changes something (verbs, after folding). Short roots must be the whole word,
// so «إعدادات» or «تذكرة» don't count. Plain navigation (links, tabs, «عرض») is not in here.
const VERBS = [
  "حفظ", "احفظ", "ارسال", "ارسل", "موافقه", "وافق", "نعم", "جدول", "شغل", "تشغيل", "انشاء", "انشي", "انشئ", "اعتماد", "اعتمد", "قبول", "اقبل", "رفض", "ارفض", "اعتذار", "اعتذر",
  "حذف", "احذف", "الغاء", "الغ", "ايقاف", "اوقف", "نشر", "انشر", "اصدار", "اصدر", "سجل", "تسجيل", "تحضير", "حضر", "تفعيل", "فعل",
  "تعطيل", "عطل", "تحديث", "حدث", "اغلاق", "اغلق", "دفع", "ادفع", "تذكير", "ذكر", "اعاده", "اعد", "تاكيد", "اكد", "تطبيق", "طبق",
  "انتظار", "ادعه", "ادع", "ادعو", "دعوه", "تراجع", "اقفل", "yes", "roll", "post",
  "send", "save", "create", "delete", "remove", "approve", "reject", "publish", "issue", "cancel", "confirm", "submit", "update",
  "close", "remind", "pay", "resend", "apply", "check", "accept", "decline", "waitlist", "invite", "run", "attend", "mark",
  "enable", "disable", "activate", "deactivate", "schedule", "retry", "rollback", "undo", "answer", "reply", "start", "stop",
];

export function changesData(text: string, isSubmit: boolean): boolean {
  if (isSubmit) return true;
  return fold(text)
    .split(" ")
    .map((w) => w.replace(/^و(?=...)/, ""))
    .some((w) => VERBS.some((v) => w === v || (v.length >= 4 && w.startsWith(v))));
}

/**
 * The user's last message clearly says «go ahead» (احفظ، إيه، تمام، أرسلها…) and has no «no» in it
 * («لا ترسلها الحين» is not a yes).
 */
const NO = /^(لا|لاء|مو|ما|بلاش|وقف|انتظر|لحظه|stop|no|dont|don't|wait|cancel|الغ|الغي|لاتسوي)$/;

/** The message holds a «no» («لا»، «لا ترسلها»، «انتظر»، «وقف»…). */
export function saidNo(message: string): boolean {
  return fold(message)
    .split(" ")
    .filter(Boolean)
    .some((w) => NO.test(w) || /^لا(?=ت)/.test(w));
}

const YES = /^و?(احفظ|احفظه|احفظها|ايه|ايوه|ايوا|نعم|تمام|اوكي|اوك|ok|okay|yes|yeah|sure|save|send|ارسل|ارسله|ارسلها|اعتمد|اعتمده|انشر|انشره|انشرها|انشي|انشئ|انشيها|انشئها|سوها|سوه|سويها|موافق|موافقه|يلا|اضغط|اضغطه|اضغطها|اكيد|ابشر|زين|كمل|نفذ|go)$/;
// Words that may sit around a yes without making it a new request («طيب احفظ»، «إيه يا مدار أرسلها الحين»).
const FILLER = /^(يا|مدار|الحين|خلاص|طيب|صح|اي|لو|سمحت|الله|يعافيك|يسلمو|تكفى|بس|please|then|now|it)$/;

/**
 * The user's message is a short go-ahead on its own («احفظ»، «إيه أرسلها»، «تمام»): only yes-words and fillers,
 * at most 5 words, no «no». A request with content («أرسل إيميل لنورة…») or a question is not a yes.
 */
export function saidYes(message: string): boolean {
  const words = fold(message).split(" ").filter(Boolean);
  if (!words.length || words.length > 5 || saidNo(message)) return false;
  return words.every((w) => YES.test(w) || FILLER.test(w)) && words.some((w) => YES.test(w));
}

/** Yes/no for a checkbox from what the user said. null = unclear. */
export function truthy(v: string): boolean | null {
  const f = fold(v);
  if (/^(نعم|ايه|اي|ايوه|صح|true|yes|on|1|مفعل|مفتوح|فعل|شغل|اكيد|تمام)$/.test(f)) return true;
  if (/^(لا|false|no|off|0|مقفل|مغلق|طفي|اقفل|لا تفعل|غير مفعل)$/.test(f)) return false;
  return null;
}

const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";
export const westernDigits = (s: string) => s.replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)));

/** YYYY-MM-DD from «2026-12-25», «25/12/2026», «2026/12/25». null when it can't tell. */
export function isoDate(v: string): string | null {
  const s = westernDigits(v).trim();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return null;
}

/** HH:MM (24h) from «18:00», «6:30», «7 مساء». null when it can't tell. */
export function hhmm(v: string): string | null {
  const s = westernDigits(v).trim();
  const m = s.match(/^(\d{1,2})(?:[:.](\d{2}))?\s*(.*)$/);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] ?? "0");
  const rest = fold(m[3] ?? "");
  if (/مساء|ليل|عصر|pm|م$/.test(rest) && h < 12) h += 12;
  if (/صباح|فجر|am|ص$/.test(rest) && h === 12) h = 0;
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

/** Typing rhythm: how many characters per step and the pause between steps (whole field in ≤ ~2.4s). */
export function typingPlan(length: number): { chunk: number; delay: number } {
  if (length <= 0) return { chunk: 1, delay: 0 };
  const total = Math.min(2400, Math.max(350, length * 45));
  const steps = Math.min(length, 70);
  return { chunk: Math.ceil(length / steps), delay: Math.round(total / steps) };
}

/** Cursor travel time for a distance in pixels. */
export const travelMs = (dist: number) => Math.round(Math.min(900, Math.max(260, 220 + dist * 0.55)));

/** Short quote for the agent. */
export const clip = (s: string, n = 80) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};
