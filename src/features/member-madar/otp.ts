// Members' «مدار»: proving a person owns the email before showing anything personal (the association's rule:
// «معرفة حالة عضوية شخصية تتطلب التحقق … رقم الجوال وحده لا يثبت الهوية»). Pure and stateless (HMAC), unit-tested.
//
//  1. start:   a 6-digit code goes to the email; the browser gets a signed challenge (email + code hash + expiry).
//  2. confirm: the code the person typed + the challenge → a signed session (email, expiry) in an httpOnly cookie.
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";

export const CODE_TTL_MS = 10 * 60 * 1000;
export const SESSION_TTL_MS = 30 * 60 * 1000;
export const SESSION_COOKIE = "madar_member";

const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64url");
const unb64 = (s: string) => Buffer.from(s, "base64url").toString("utf8");
const sign = (secret: string, data: string) => createHmac("sha256", secret).update(data).digest("base64url");
const same = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

export const normalizeEmail = (e: string) => e.trim().toLowerCase();
export const isEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 200;
export const newCode = () => String(randomInt(0, 1_000_000)).padStart(6, "0");
/** Arabic-Indic digits and spaces → a 6-digit code, or null. */
export function cleanCode(raw: string): string | null {
  const s = String(raw ?? "").replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/\s|-/g, "");
  return /^\d{6}$/.test(s) ? s : null;
}

/** The signed challenge for (email, code). The code itself is not in it, only a keyed hash. */
export function makeChallenge(secret: string, email: string, code: string, now = Date.now()): string {
  const exp = now + CODE_TTL_MS;
  const body = b64(JSON.stringify({ e: normalizeEmail(email), exp }));
  return `${body}.${sign(secret, `code|${body}|${code}`)}`;
}

/** The email the code was sent to, when the code matches and hasn't expired; otherwise null. */
export function checkChallenge(secret: string, challenge: string, code: string, now = Date.now()): string | null {
  const [body, mac] = String(challenge ?? "").split(".");
  if (!body || !mac || !same(mac, sign(secret, `code|${body}|${code}`))) return null;
  try {
    const { e, exp } = JSON.parse(unb64(body)) as { e: string; exp: number };
    return typeof e === "string" && typeof exp === "number" && exp > now ? e : null;
  } catch {
    return null;
  }
}

export function makeSession(secret: string, email: string, now = Date.now()): string {
  const body = b64(JSON.stringify({ e: normalizeEmail(email), exp: now + SESSION_TTL_MS }));
  return `${body}.${sign(secret, `session|${body}`)}`;
}

/** The verified email in a session cookie, or null (bad signature, expired, malformed). */
export function readSession(secret: string, token: string | undefined | null, now = Date.now()): string | null {
  const [body, mac] = String(token ?? "").split(".");
  if (!body || !mac || !same(mac, sign(secret, `session|${body}`))) return null;
  try {
    const { e, exp } = JSON.parse(unb64(body)) as { e: string; exp: number };
    return typeof e === "string" && typeof exp === "number" && exp > now ? e : null;
  } catch {
    return null;
  }
}
