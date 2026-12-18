// Which page a change request is about. The request form and «مدار» add it to the request text, so the AI that
// writes the plan (which reads text, not screenshots) changes the page the user was looking at. Pure (unit-tested).
import appMap from "@/generated/app-map.json";

type MapPage = { route: string; title: string | null };
const PAGES = (appMap as { pages: MapPage[] }).pages;

/** The app-map route for a real path, e.g. "/app/members/1f2e…" → { route: "/app/members/[id]", title: "…" }. */
export function pageOf(path: string | null | undefined): { route: string; title: string } | null {
  if (!path || !path.startsWith("/app")) return null;
  const parts = path.split("?")[0].replace(/\/+$/, "").split("/");
  for (const p of PAGES) {
    const r = p.route.split("/");
    if (r.length !== parts.length) continue;
    if (r.every((seg, i) => seg === parts[i] || /^\[.+\]$/.test(seg))) return { route: p.route, title: p.title ?? p.route };
  }
  return null;
}

/** Pages that are not «about» anything: the request form itself and the chat home. */
export const isNeutralPage = (path: string) =>
  path === "/app" || path === "/app/tickets" || path === "/app/tickets/mine" || path.startsWith("/app/tickets/new");

/** The line appended to a request: «(الصفحة المقصودة: «تفاصيل عضو» — /app/members/[id])». Empty if unknown. */
export function pageNote(route: string | null | undefined): string {
  const p = PAGES.find((x) => x.route === route);
  if (!p || isNeutralPage(p.route)) return "";
  return `\n\n(الصفحة المقصودة: «${p.title ?? p.route}» — ${p.route})`;
}

export const LAST_PAGE_KEY = "madar:lastPage";
