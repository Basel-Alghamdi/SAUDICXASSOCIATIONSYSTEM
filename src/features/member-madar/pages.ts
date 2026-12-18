// Members' «مدار» may only open the public pages: never /app, never a token page it was not given.
export const MEMBER_PAGES = {
  home: ["/", "الصفحة الرئيسية"],
  plans: ["/join", "العضويات وطلب الانضمام"],
  events: ["/events", "الفعاليات القادمة"],
} as const;

export type MemberPageKey = keyof typeof MEMBER_PAGES;

/** A page key or a public path («مدار» for members) → the path, or null when it isn't allowed. */
export function memberPathOf(page: string): string | null {
  const p = String(page ?? "").trim();
  if (Object.hasOwn(MEMBER_PAGES, p)) return MEMBER_PAGES[p as MemberPageKey][0];
  if (p.includes("..") || p.includes("//")) return null;
  // /join, /join/apply/<PLAN>, /events, /events/<slug>, /join/status/<token> (only when the page itself gave it)
  const ok = /^\/(join(\/apply\/[A-Za-z_]{2,20}|\/status\/[\w-]{8,80})?|events(\/[\w-]{1,120})?)?$/.test(p);
  return ok ? p.replace(/\/$/, "") || "/" : null;
}

/** Plan code from an apply path, upper-cased (/join/apply/ambassador → /join/apply/AMBASSADOR). */
export const canonicalPath = (p: string) => p.replace(/^\/join\/apply\/([A-Za-z_]+)$/, (_m, c: string) => `/join/apply/${c.toUpperCase()}`);
