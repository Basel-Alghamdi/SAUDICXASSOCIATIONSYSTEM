// Generates src/generated/app-map.json: the app's pages and database tables, so AI triage can judge
// feasibility ("does a members page exist?"). Runs before every build (npm "prebuild").
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const appDir = path.join(root, "src/app");

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : [p];
  });
}

const files = walk(appDir);
const pages = files
  .filter((f) => /\/page\.tsx$/.test(f))
  .map((f) => {
    const rel = path.relative(appDir, path.dirname(f)).split(path.sep).filter((s) => !/^\(.*\)$/.test(s));
    const route = "/" + rel.join("/");
    const src = fs.readFileSync(f, "utf8");
    // `title: "…"`, `title: t("…")` or `title: { absolute: `${t("…")}…` }` (pages are translated with t()).
    const m = src.match(/title:\s*(?:t\(\s*|\{\s*absolute:\s*`\$\{t\(\s*)?"([^"]+)"/);
    const title = m?.[1] ?? null;
    const adminOnly = /requireAdmin\(/.test(src);
    return { route: route === "/" ? "/" : route, title, adminOnly };
  })
  .sort((a, b) => a.route.localeCompare(b.route));

const apiRoutes = files
  .filter((f) => /\/route\.tsx?$/.test(f) && f.includes(`${path.sep}api${path.sep}`))
  .map((f) => "/" + path.relative(appDir, path.dirname(f)).split(path.sep).join("/"))
  .sort();

const tables = {};
const migDir = path.join(root, "supabase/migrations");
for (const f of fs.readdirSync(migDir).filter((x) => x.endsWith(".sql")).sort()) {
  const sql = fs.readFileSync(path.join(migDir, f), "utf8");
  for (const m of sql.matchAll(/create table (?:if not exists )?public\.(\w+)\s*\(([\s\S]*?)\n\);/gi)) {
    tables[m[1]] = m[2]
      .split("\n")
      .map((l) => l.trim().match(/^([a-z_][a-z0-9_]*)\s+(?!key\b)/i)?.[1])
      .filter((c) => c && !["constraint", "primary", "unique", "check", "foreign"].includes(c.toLowerCase()));
  }
  for (const m of sql.matchAll(/alter table public\.(\w+)\s+([\s\S]*?);/gi)) {
    for (const c of m[2].matchAll(/add column (?:if not exists )?(\w+)/gi)) (tables[m[1]] ??= []).push(c[1]);
  }
}

const out = { pages, apiRoutes, tables };
fs.writeFileSync(path.join(root, "src/generated/app-map.json"), JSON.stringify(out, null, 2) + "\n");
console.log(`app-map: ${pages.length} pages, ${apiRoutes.length} api routes, ${Object.keys(tables).length} tables`);
