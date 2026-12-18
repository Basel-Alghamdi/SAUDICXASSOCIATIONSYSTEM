// «مدار» on screen: reads and operates the real page in front of the user (browser only). Everything happens in
// the user's own session through the page's own inputs and buttons, so the usual permissions and checks apply.
import { driver, type Aim } from "./store";
import { bestMatch, changesData, clip, fold, hhmm, isoDate, travelMs, truthy, typingPlan } from "./model";

type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
export type Control = {
  el: Field;
  kind: "text" | "textarea" | "select" | "radio" | "checkbox" | "date" | "time" | "datetime" | "number" | "url" | "email";
  label: string;
  /** Other names that may be used for it (name attribute, placeholder). */
  alt: string[];
  radios?: HTMLInputElement[];
  options?: { text: string; value: string }[];
  form: HTMLFormElement | null;
  /** Saves the moment it changes (a switch or choice with no save button), so it needs the user's yes first. */
  instant: boolean;
};
export type Btn = {
  el: HTMLElement;
  text: string;
  submit: boolean;
  changes: boolean;
  link: boolean;
  /** Why «مدار» must not press it (opens outside the platform, signs out, a decision only the admin makes…). */
  blocked?: string;
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const text = (el: Element | null | undefined) => (el instanceof HTMLElement ? el.innerText : (el?.textContent ?? "")).replace(/\s+/g, " ").trim();
const firstLine = (el: Element | null | undefined) => ((el instanceof HTMLElement ? el.innerText : (el?.textContent ?? "")).split("\n").map((s) => s.trim()).find(Boolean) ?? "");

export const root = () => document.querySelector("main");

function shown(el: Element): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (el.closest("[hidden], [aria-hidden='true'], [inert]")) return false;
  const box = el.classList.contains("sr-only") ? (el.closest("label") ?? el) : el; // sr-only radios live inside a visible label
  if (!box.getClientRects().length) return false;
  const st = getComputedStyle(box);
  return st.visibility !== "hidden" && st.display !== "none";
}

function labelText(el: Field): string {
  const aria = el.getAttribute("aria-label");
  if (aria) return aria.trim();
  const lab = el.labels?.[0] ?? el.closest("label");
  if (lab) {
    const span = lab.querySelector(":scope > span");
    const t = span ? firstLine(span) : firstLine(lab);
    if (t && !(el instanceof HTMLSelectElement && t === firstLine(el))) return t;
  }
  const legend = el.closest("fieldset")?.querySelector(":scope > legend");
  if (legend) return firstLine(legend);
  return (el.getAttribute("placeholder") ?? el.getAttribute("name") ?? "").trim();
}

function kindOf(el: Field): Control["kind"] | null {
  if (el instanceof HTMLTextAreaElement) return "textarea";
  if (el instanceof HTMLSelectElement) return "select";
  const t = (el.getAttribute("type") ?? "text").toLowerCase();
  if (["hidden", "submit", "button", "reset", "image", "file", "password"].includes(t)) return null;
  if (t === "datetime-local") return "datetime";
  if (t === "radio" || t === "checkbox" || t === "date" || t === "time" || t === "number" || t === "url" || t === "email") return t;
  if (el.inputMode === "url") return "url";
  return "text";
}

export const submitOf = (f: HTMLFormElement | null) =>
  f ? Array.from(f.querySelectorAll<HTMLButtonElement>("button")).find((b) => b.type === "submit" && shown(b)) : undefined;
function reactProps(el: Element): Record<string, unknown> | undefined {
  const k = Object.keys(el).find((x) => x.startsWith("__reactProps$"));
  return k ? (el as unknown as Record<string, Record<string, unknown>>)[k] : undefined;
}
/** A plain search/filter form (GET, no server action or submit handler): submitting it would reload the whole page. */
export function isGetForm(f: HTMLFormElement | null): boolean {
  if (!f || (f.getAttribute("method") ?? "get").toLowerCase() !== "get") return false;
  // React server-action forms get action="javascript:…" or a hidden $ACTION input; client forms have onSubmit/action props.
  if ((f.getAttribute("action") ?? "").startsWith("javascript:") || f.querySelector("input[name^='$ACTION']")) return false;
  const props = reactProps(f);
  return typeof props?.onSubmit !== "function" && typeof props?.action !== "function";
}

/** Every fillable control on the page (radios grouped by name). */
export function controls(): Control[] {
  const main = root();
  if (!main) return [];
  const out: Control[] = [];
  const groups = new Map<HTMLFormElement | null, Map<string, Control>>(); // radios: one control per name per form
  for (const el of Array.from(main.querySelectorAll<Field>("input, textarea, select"))) {
    if (el.disabled || el.closest("[data-madar-ignore]") || !shown(el)) continue;
    const kind = kindOf(el);
    if (!kind) continue;
    const form = el.form ?? el.closest("form");
    const choice = kind === "checkbox" || kind === "radio" || kind === "select";
    const instant = choice && !submitOf(form) && !(form && isGetForm(form));
    if (kind === "radio" && el instanceof HTMLInputElement) {
      if (!groups.has(form)) groups.set(form, new Map());
      const g = el.name ? groups.get(form)!.get(el.name) : undefined;
      const opt = firstLine(el.closest("label")) || el.value;
      if (g) {
        g.radios!.push(el);
        g.options!.push({ text: opt, value: el.value });
        continue;
      }
      const legend = el.closest("fieldset")?.querySelector(":scope > legend");
      const c: Control = { el, kind, label: legend ? firstLine(legend) : el.getAttribute("aria-label") || el.name, alt: [el.name], radios: [el], options: [{ text: opt, value: el.value }], form, instant };
      if (el.name) groups.get(form)!.set(el.name, c);
      out.push(c);
      continue;
    }
    const c: Control = { el, kind, label: labelText(el), alt: [el.name, el.getAttribute("placeholder") ?? ""].filter(Boolean), form, instant };
    if (el instanceof HTMLSelectElement) c.options = Array.from(el.options).filter((o) => !o.disabled).map((o) => ({ text: o.text.trim(), value: o.value }));
    out.push(c);
  }
  return out;
}

function valueOf(c: Control): string {
  if (c.kind === "radio") {
    const on = c.radios!.find((r) => r.checked);
    return on ? (c.options![c.radios!.indexOf(on)]?.text ?? on.value) : "";
  }
  if (c.kind === "checkbox") return (c.el as HTMLInputElement).checked ? "مفعّل" : "غير مفعّل";
  if (c.el instanceof HTMLSelectElement) return c.el.selectedOptions[0]?.text.trim() ?? "";
  return c.el.value;
}

const KIND_AR: Record<Control["kind"], string> = {
  text: "نص", textarea: "نص طويل", select: "اختيار من قائمة", radio: "اختيار", checkbox: "صح/خطأ",
  date: "تاريخ YYYY-MM-DD", time: "وقت HH:MM", datetime: "تاريخ ووقت YYYY-MM-DD HH:MM", number: "رقم", url: "رابط https://", email: "إيميل",
};

function hintOf(c: Control): string {
  const box = c.kind === "radio" ? c.el.closest("fieldset") : (c.el.labels?.[0] ?? c.el.closest("label"));
  const parts: string[] = [];
  const alert = box?.querySelector("[role=alert]");
  if (alert && text(alert)) parts.push(`⚠️ خطأ: «${text(alert)}»`);
  const ph = c.el.getAttribute("placeholder");
  if (ph && ph !== c.label && c.kind !== "url") parts.push(`مثال: «${clip(ph.replace(/^مثال:\s*/, ""), 60)}»`);
  const hint = box?.querySelector(":scope > span.field__help, :scope > span.text-mist, :scope span.block.text-sm");
  if (hint && text(hint) && text(hint) !== c.label && !alert) parts.push(`ملاحظة: ${clip(text(hint), 90)}`);
  if (c.instant) parts.push("يُحفظ فور تغييره (يحتاج موافقة)");
  return parts.length ? ` — ${parts.join(" — ")}` : "";
}

export function describe(c: Control): string {
  const v = valueOf(c);
  const opts = c.options && c.kind !== "checkbox" ? ` الخيارات: ${c.options.slice(0, 14).map((o) => `«${o.text}»`).join(" | ")}.` : "";
  const now = v ? ` الحالي: «${clip(v, 70)}».` : " فاضي.";
  return `- «${c.label}» [${KIND_AR[c.kind]}]${now}${opts}${hintOf(c)}`;
}

// Never pressed by «مدار»: decisions the admin takes on screen, signing out, payments.
function blockedWhy(el: HTMLElement, t: string, link: boolean): string | undefined {
  const f = fold(t);
  if (/تسجيل الخروج|sign out|log ?out/.test(f)) return "تسجيل الخروج";
  if (/دفع|payment/.test(f) && !link) return "تأكيد الدفع يسويه المسؤول بنفسه";
  if (/^\/app\/tickets\/[^/]+$/.test(location.pathname) && !/^\/app\/tickets\/(new|mine)$/.test(location.pathname) && !link && el.tagName !== "SUMMARY")
    return "قرارات طلبات التطوير (اعتماد، رفض، تراجع، إغلاق) يسويها المسؤول بنفسه من الشاشة";
  if (link) {
    const a = el as HTMLAnchorElement;
    if (a.target === "_blank") return "يفتح في نافذة جديدة؛ قل للمستخدم يضغطه بنفسه";
    const href = a.getAttribute("href") ?? "";
    if (!href.startsWith("/app") && !href.startsWith("#")) return `يطلع من المنصة (${href}); قل للمستخدم يضغطه بنفسه`;
  }
  return undefined;
}

/** Visible buttons and links on the page (the sidebar and «مدار» itself are outside <main>). */
export function buttons(includeDisabled = false): Btn[] {
  const main = root();
  if (!main) return [];
  const seen = new Set<Element>();
  const out: Btn[] = [];
  for (const el of Array.from(main.querySelectorAll<HTMLElement>("button, a[href], [role=button], [role=tab], summary"))) {
    if (seen.has(el) || el.closest("[data-madar-ignore]") || !shown(el)) continue;
    if (!includeDisabled && (el as HTMLButtonElement).disabled) continue;
    seen.add(el);
    const t = (text(el) || el.getAttribute("aria-label") || el.getAttribute("title") || "").trim();
    if (!t) continue;
    const link = el instanceof HTMLAnchorElement;
    const form = el instanceof HTMLButtonElement ? el.form : null;
    const isSubmit = el instanceof HTMLButtonElement && el.type === "submit";
    const search = !!form && isSubmit && isGetForm(form); // a search/filter button changes nothing
    const submit = !!form && isSubmit && !search;
    out.push({ el, text: clip(t, link ? 55 : 70), submit, changes: !link && !search && el.tagName !== "SUMMARY" && changesData(t, submit), link, blocked: blockedWhy(el, t, link) });
  }
  return out;
}

function screenMessages(): string[] {
  const main = root();
  if (!main) return [];
  const msgs = Array.from(main.querySelectorAll("[role=alert], [role=status], output"))
    .filter((e) => shown(e) && !e.closest("label")) // field errors are listed with their field
    .map((e) => clip(text(e), 160))
    .filter(Boolean);
  return Array.from(new Set(msgs)).slice(0, 6);
}

function formTitle(f: HTMLFormElement | null): string {
  if (!f) return "";
  const h = f.querySelector("h2, h3, legend");
  return h ? clip(firstLine(h), 50) : (f.getAttribute("aria-label") ?? "");
}

/** The page as text for the agent: title, forms with their fields, buttons and messages. */
export function snapshot(): string {
  const main = root();
  if (!main) return "الصفحة ما زالت تحمّل. استدعِ ui_read بعد لحظة.";
  const title = text(main.querySelector("h1")) || document.title;
  const lines = [`الصفحة المفتوحة: «${title}» (${location.pathname}).`];
  const cs = controls();
  const forms = Array.from(new Set(cs.map((c) => c.form)));
  const bs = buttons(true);
  forms.forEach((f, i) => {
    const name = formTitle(f);
    lines.push(forms.length > 1 ? `نموذج ${i + 1}${name ? ` «${name}»` : ""}:` : "الحقول:");
    cs.filter((c) => c.form === f).forEach((c) => lines.push(describe(c)));
    const sub = f ? bs.find((b) => b.el instanceof HTMLButtonElement && b.el.form === f && b.el.type === "submit") : undefined;
    if (sub) lines.push(`  زر ${sub.submit ? "الحفظ" : "البحث"}: «${sub.text}»${(sub.el as HTMLButtonElement).disabled ? " (يتفعّل بعد تعبئة المطلوب)" : ""}`);
  });
  const others = bs.filter((b) => !(b.el instanceof HTMLButtonElement && b.el.form && b.el.type === "submit"));
  const tag = (b: Btn) => `«${b.text}»${b.blocked ? " (لا تضغطه)" : ""}${(b.el as HTMLButtonElement).disabled ? " (غير متاح الآن)" : ""}`;
  const act = others.filter((b) => b.changes).map(tag);
  const nav = others.filter((b) => !b.changes).map(tag);
  if (act.length) lines.push(`أزرار تنفّذ شيء (تحتاج موافقة): ${act.slice(0, 14).join("، ")}.`);
  if (nav.length) lines.push(`روابط وأزرار عرض: ${nav.slice(0, 18).join("، ")}${nav.length > 18 ? `، و${nav.length - 18} غيرها` : ""}.`);
  const msgs = screenMessages();
  if (msgs.length) lines.push(`رسائل على الشاشة: ${msgs.map((m) => `«${m}»`).join("، ")}.`);
  const body = text(main).replace(title, "").trim();
  if (body) lines.push(`محتوى الصفحة (مختصر): ${clip(body, cs.length <= 2 ? 700 : 450)}`);
  return lines.join("\n");
}

// ---------------------------------------------------------------------------- finding things

/** Text of a box including what's typed in its fields (a plan card's name lives in an input). */
function boxText(el: Element): string {
  const vals = Array.from(el.querySelectorAll<HTMLInputElement>("input[type=text], input:not([type])")).map((i) => i.value);
  return fold(`${text(el)} ${vals.join(" ")}`);
}

/** A box is named `s` when one of its headings, or a field in it (a plan card's name), says exactly that. */
function named(box: Element, s: string, self: Element): boolean {
  const heads = Array.from(box.querySelectorAll("h1, h2, h3, h4, legend, summary")).map((h) => fold(firstLine(h)));
  const vals = Array.from(box.querySelectorAll<HTMLInputElement>("input[type=text], input:not([type])")).filter((i) => i !== self).map((i) => fold(i.value));
  return heads.includes(s) || vals.includes(s) || fold(box.getAttribute("aria-label") ?? "") === s;
}

/**
 * When the same field/button repeats (one per plan, member, registrant…), keep the ones inside the innermost box
 * that names `section`: first by an exact heading/field, else by any mention. Two separate boxes = ambiguous (none).
 */
function within<T extends { el: Element }>(items: T[], section?: string): T[] {
  const s = fold(section ?? "");
  if (!s) return items;
  const main = root();
  const pick = (test: (box: Element, self: Element) => boolean) => {
    const hits: { it: T; box: Element }[] = [];
    for (const it of items)
      for (let a: Element | null = it.el.parentElement; a && a !== main; a = a.parentElement)
        if (test(a, it.el)) {
          hits.push({ it, box: a });
          break;
        }
    if (!hits.length) return null;
    const boxes = Array.from(new Set(hits.map((h) => h.box)));
    const inner = boxes.filter((b) => !boxes.some((o) => o !== b && b.contains(o)));
    return inner.length === 1 ? hits.filter((h) => h.box === inner[0]).map((h) => h.it) : [];
  };
  return pick((a, self) => named(a, s, self)) ?? pick((a) => boxText(a).includes(s)) ?? [];
}

/** The field the agent means, or null. `twins` = the same field repeats (one per card/row) and no section was given. */
export function findControl(query: string, section?: string): { control: Control; twins: string[] } | null {
  const cs = within(controls(), section);
  const c = bestMatch(query, cs, (x) => [x.label, ...x.alt]);
  if (!c) return null;
  const same = cs.filter((x) => x !== c && fold(x.label) === fold(c.label));
  const twins = same.length ? [c, ...same].map((x) => formTitle(x.form) || fold(x.label)).filter(Boolean) : [];
  return { control: c, twins };
}

/** The button the agent means, or null. `twins` > 0 = the same button repeats (one per row): a section is needed. */
export function findButton(query: string, section?: string, includeDisabled = false): (Btn & { twins: number }) | null {
  const bs = within(buttons(includeDisabled), section);
  const q = fold(query);
  let b: Btn | null = null;
  // «احفظ» / «save» = the save button of the form on the page.
  if (/^(حفظ|احفظ|save|submit)$/.test(q)) {
    const subs = bs.filter((x) => x.submit);
    if (subs.length === 1) b = subs[0];
  }
  b ??= bestMatch(query, bs, (x) => [x.text, x.el.getAttribute("aria-label") ?? ""]);
  if (!b) return null;
  const twins = bs.filter((x) => x !== b && fold(x.text) === fold(b!.text)).length;
  return { ...b, twins };
}

// ---------------------------------------------------------------------------- the visible part

let last = { x: -1, y: -1 };

/** Scroll the element into view and glide the cursor to it. */
export async function moveTo(el: Element, aim: Aim, ring: "focus" | "armed" | null = "focus") {
  driver.check();
  const box = el.classList.contains("sr-only") ? (el.closest("label") ?? el) : el;
  const r0 = box.getBoundingClientRect();
  if (r0.top < 90 || r0.bottom > innerHeight - 160) {
    box.scrollIntoView({ behavior: "smooth", block: "center" });
    await sleep(450);
  }
  const r = box.getBoundingClientRect();
  const x = r.left + r.width / 2;
  const y = r.top + r.height / 2;
  const dist = last.x < 0 ? 420 : Math.hypot(x - last.x, y - last.y);
  last = { x, y };
  const ms = travelMs(dist);
  driver.point(box, aim, ring, ms);
  await sleep(ms + 60);
  driver.check();
}

export async function clickEl(el: HTMLElement) {
  await moveTo(el, "center", "focus");
  driver.click();
  await sleep(170);
  driver.check();
  // The user already said yes to «مدار»; a page's own «are you sure?» box would only block the click.
  const confirm = window.confirm;
  window.confirm = () => true;
  try {
    el.click();
  } finally {
    setTimeout(() => (window.confirm = confirm), 0);
  }
}

/** Submits a search/filter form without reloading the page (a reload would cut «مدار» and the call). */
export function getFormUrl(btn: HTMLButtonElement): string | null {
  return btn.form ? formUrl(btn.form, btn) : null;
}

/** Where a search/filter form would go (its fields as ?query), or null when it's not a plain GET form. */
export function formUrl(f: HTMLFormElement, submitter?: HTMLButtonElement): string | null {
  if (!isGetForm(f)) return null;
  const url = new URL(f.getAttribute("action") || location.pathname, location.href);
  const data = new FormData(f, submitter);
  const q = new URLSearchParams();
  data.forEach((v, k) => typeof v === "string" && v !== "" && q.append(k, v));
  return `${url.pathname}${q.size ? `?${q}` : ""}`;
}

function setNative(el: Field, v: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, v);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

const coarse = () => matchMedia("(pointer: coarse)").matches;

/** Types the value into the field the way a person would (fast), so the page's own state updates. */
async function type(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const prev = document.activeElement as HTMLElement | null;
  if (!coarse()) el.focus({ preventScroll: true }); // phones would pop up their keyboard
  setNative(el, "");
  const { chunk, delay } = typingPlan(value.length);
  for (let i = chunk; i < value.length + chunk; i += chunk) {
    driver.check();
    setNative(el, value.slice(0, Math.min(i, value.length)));
    if (el instanceof HTMLTextAreaElement) el.scrollTop = el.scrollHeight;
    await sleep(delay);
  }
  el.dispatchEvent(new Event("change", { bubbles: true }));
  await sleep(120);
  if (!coarse()) {
    el.blur();
    if (prev?.closest("[data-madar-panel]")) prev.focus({ preventScroll: true }); // back to «مدار»'s chat box
  }
}

/** Fills one control. Returns what was set (for the agent), or an Arabic problem. */
export async function fill(c: Control, raw: string): Promise<{ ok: true; shown: string } | { ok: false; error: string }> {
  const value = raw.trim();
  if (c.kind === "radio" || c.kind === "select") {
    const opt = bestMatch(value, c.options ?? [], (o) => [o.text, o.value], 0.4);
    if (!opt) return { ok: false, error: `ما لقيت «${value}» في خيارات «${c.label}». الخيارات: ${(c.options ?? []).map((o) => `«${o.text}»`).join(" | ")}.` };
    if (c.kind === "radio") {
      const r = c.radios![c.options!.indexOf(opt)];
      await clickEl(r.closest("label") ?? r);
      if (!r.checked) r.click();
    } else {
      await moveTo(c.el, "start");
      setNative(c.el, opt.value);
      c.el.dispatchEvent(new Event("change", { bubbles: true }));
      await sleep(250);
    }
    return { ok: true, shown: opt.text };
  }
  if (c.kind === "checkbox") {
    const want = truthy(value);
    if (want === null) return { ok: false, error: `«${c.label}»: قل نعم أو لا.` };
    const el = c.el as HTMLInputElement;
    if (el.checked !== want) {
      await clickEl(el.closest("label") ?? el);
      await sleep(60);
      if (el.checked !== want) el.click();
    } else await moveTo(el.closest("label") ?? el, "center");
    return { ok: true, shown: want ? "مفعّل" : "غير مفعّل" };
  }
  if (c.kind === "date" || c.kind === "time" || c.kind === "datetime") {
    let v: string | null;
    if (c.kind === "datetime") {
      const [d, t] = value.replace("T", " ").split(/\s+/);
      const dd = isoDate(d ?? "");
      const tt = hhmm(t ?? "");
      v = dd && tt ? `${dd}T${tt}` : null;
    } else v = c.kind === "date" ? isoDate(value) : hhmm(value);
    if (!v) return { ok: false, error: `«${c.label}»: الصيغة لازم تكون ${KIND_AR[c.kind].replace(/^[^A-Z]+/, "")}.` };
    await moveTo(c.el, "start");
    setNative(c.el, v);
    c.el.dispatchEvent(new Event("change", { bubbles: true }));
    await sleep(300);
    return { ok: true, shown: v.replace("T", " ") };
  }
  await moveTo(c.el, "start");
  await type(c.el as HTMLInputElement | HTMLTextAreaElement, value);
  return { ok: true, shown: clip(value, 80) };
}

// ---------------------------------------------------------------------------- waiting for the page

/** Resolves when <main> stops changing for `quiet` ms (or after `max`). */
export function settle(max = 8000, quiet = 450): Promise<void> {
  return new Promise((res) => {
    const main = root() ?? document.body;
    let t = setTimeout(done, quiet);
    const hard = setTimeout(done, max);
    const obs = new MutationObserver(() => {
      clearTimeout(t);
      t = setTimeout(done, quiet);
    });
    obs.observe(main, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["disabled", "aria-busy"] });
    function done() {
      obs.disconnect();
      clearTimeout(t);
      clearTimeout(hard);
      res();
    }
  });
}

/** Waits until the address bar shows `path` (with its ?query when given) and the page is there. */
export async function waitPath(path: string, max = 12_000): Promise<boolean> {
  const start = Date.now();
  const want = new URL(path, location.href);
  const withQuery = path.includes("?");
  while (Date.now() - start < max) {
    const here = location.pathname === want.pathname && (!withQuery || new URLSearchParams(location.search).toString() === want.searchParams.toString());
    if (here && root()) return true;
    await sleep(120);
  }
  return false;
}

/** After a click: wait for navigation or the page's «جاري الحفظ…» to finish, then for the page to settle. */
export async function afterClick(prevPath: string, clicked?: HTMLElement, href?: string) {
  await sleep(350);
  if (href) await waitPath(href, 15_000); // the address changes only once the new page has rendered
  const start = Date.now();
  while (Date.now() - start < 15_000) {
    const busy =
      (clicked instanceof HTMLButtonElement && clicked.isConnected && (clicked.disabled || clicked.getAttribute("aria-busy") === "true")) ||
      !!root()?.querySelector('button[aria-busy="true"]') ||
      Array.from(root()?.querySelectorAll<HTMLButtonElement>("button[disabled]") ?? []).some((b) => /جاري|…|\.\.\./.test(text(b)) || /ing\b/i.test(text(b)));
    if (!busy) break;
    await sleep(200);
  }
  if (location.pathname !== prevPath) await sleep(300);
  await settle(6000, 500);
}
