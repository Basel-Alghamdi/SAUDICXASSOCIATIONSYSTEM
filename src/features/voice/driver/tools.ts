// «مدار» on screen: the agent's page tools. They open pages, fill fields and press buttons on the user's own screen,
// visibly (cursor, typing), so the user watches the work happen. Anything that saves, sends or changes data needs
// two calls: the first only points at it; the second (confirmed=true) does it, and only if that same thing was
// pointed at. One yes = one press.
import { PAGES, isPageKey } from "../lookup";
import { afterClick, buttons, clickEl, controls, fill, findButton, findControl, formUrl, getFormUrl, isGetForm, moveTo, settle, snapshot, submitOf, waitPath } from "./dom";
import { driver, Stopped } from "./store";
import { fold, saidNo, saidYes } from "./model";

export type UiToolDeps = {
  navigate: (path: string) => void;
  /** The user's latest message (and its position): a clear «احفظ/إيه/أرسلها» there counts as the yes for ONE press. */
  lastUserMessage?: () => { text: string; id: number } | null;
  /** Which pages ui_open may go to (default: the staff app's /app pages). The members' «مدار» passes public pages. */
  resolvePath?: (page: string) => string | null;
  /** What to list when the page is unknown. */
  pagesHint?: string;
};

const STOPPED = "المستخدم ضغط «إيقاف»: توقّف عن التحكم بالشاشة ولا تستدعِ أدوات ui_ حتى يطلب منك المستخدم تكمل. اسأله وش يبغى.";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const pathOf = (page: string): string | null => {
  if (isPageKey(page)) return PAGES[page][0];
  const p = page.trim();
  return /^\/app(\/[\w\-./]*)?(\?[^\s#]*)?$/.test(p) && !p.includes("..") && !p.includes("//") ? p.replace(/\/$/, "") || "/app" : null;
};

// One page action at a time: the agent may send several calls at once, and typing, clicking and the cursor must
// not interleave (e.g. «save» pressed while the message is still being typed).
let queue: Promise<unknown> = Promise.resolve();

function run(note: string, arg: string, fn: () => Promise<string>): Promise<string> {
  const next = queue.then(() => runNow(note, arg, fn));
  queue = next.catch(() => {});
  return next;
}

async function runNow(note: string, arg: string, fn: () => Promise<string>): Promise<string> {
  try {
    driver.begin(note, arg);
    return await fn();
  } catch (e) {
    if (e instanceof Stopped) return STOPPED;
    return "صار خطأ في الصفحة. استدعِ ui_read وشوف وش على الشاشة.";
  } finally {
    driver.end();
  }
}

export function createUiTools(deps: UiToolDeps) {
  // What was pointed at and waits for the user's yes: page + thing (+ value for switches) → the user's message
  // count when it was pointed at.
  const armed = new Map<string, number>();
  const arm = (key: string) => {
    armed.clear();
    armed.set(key, deps.lastUserMessage?.()?.id ?? 0);
  };
  // A confirmed press needs a message from the user, used for one press only («احفظ» can't also send):
  //  - after «مدار» pointed at this exact thing and asked, any answer that isn't a «no»; or
  //  - a clear go-ahead («احفظ»، «أرسلها») the user gave on their own.
  let usedYes = -1;
  const mayPress = (key: string, confirmed: unknown) => {
    if (confirmed !== true) return false;
    const last = deps.lastUserMessage?.();
    if (!last || last.id === usedYes) return false;
    const at = armed.get(key);
    const ok = (at !== undefined && last.id > at && !saidNo(last.text)) || saidYes(last.text);
    if (ok) usedYes = last.id;
    return ok;
  };

  async function go(path: string) {
    const bare = path.split("?")[0];
    if (location.pathname + location.search === path) return;
    const vis = (sel: string) => Array.from(document.querySelectorAll<HTMLAnchorElement>(sel)).find((a) => a.getClientRects().length);
    const side = (href: string) => vis(`aside a[href="${href}"]`);
    const inPage = (href: string) => vis(`main a[href="${href}"]`);
    const direct = side(path) ?? inPage(path);
    if (direct) {
      await clickEl(direct);
    } else {
      // e.g. «حملة جديدة»: open «الحملات» from the sidebar first, then press its «جديد» button, like a person would.
      const parent = Object.values(PAGES)
        .map(([p]) => p as string)
        .filter((p) => p !== "/app" && bare.startsWith(`${p}/`))
        .sort((a, b) => b.length - a.length)[0];
      const viaSide = parent && parent !== location.pathname ? side(parent) : undefined;
      if (viaSide) {
        await clickEl(viaSide);
        await waitPath(parent!);
        await settle(4000, 350);
      }
      const link = inPage(path);
      if (link) await clickEl(link);
      else deps.navigate(path);
    }
    await waitPath(path);
    await settle(6000, 450);
  }

  return {
    ui_open: (p: { page?: string }) =>
      run("يفتح الصفحة", "", async () => {
        const path = (deps.resolvePath ?? pathOf)(String(p?.page ?? ""));
        if (!path) return `صفحة غير معروفة. المتاح: ${deps.pagesHint ?? `${Object.keys(PAGES).join(", ")} (أو مسار يبدأ بـ /app)`}.`;
        armed.clear();
        await go(path);
        if (location.pathname !== path.split("?")[0]) return `ما انفتحت الصفحة (يمكن ما عند المستخدم صلاحية). المفتوح الحين: ${location.pathname}.`;
        return snapshot();
      }),

    ui_read: () => run("يقرأ الصفحة", "", async () => snapshot()),

    ui_fill: (p: { field?: string; value?: string | number | boolean; section?: string; confirmed?: boolean }) =>
      run("يكتب: {x}", String(p?.field ?? ""), async () => {
        const field = String(p?.field ?? "").trim();
        const value = p?.value === undefined || p?.value === null ? "" : String(p.value);
        if (!field) return "حدد اسم الحقل كما يظهر في الصفحة.";
        const found = findControl(field, p?.section);
        if (found && found.twins.length && !p?.section)
          return `الحقل «${found.control.label}» مكرر في الصفحة (${found.twins.map((x) => `«${x}»`).join("، ")}). استدعِ ui_fill مرة ثانية مع section باسم البطاقة المقصودة.`;
        const c = found?.control;
        if (!c) {
          const list = controls().map((x) => `«${x.label}»`);
          if (!list.length) return "ما فيه حقول في هذه الصفحة. افتح صفحة النموذج أول (ui_open أو ui_click على زر «جديد»).";
          return `ما لقيت حقل «${field}»${p?.section ? ` في «${p.section}»` : ""}. الحقول: ${Array.from(new Set(list)).join("، ")}. إذا الحقل مكرر (مثل لكل خطة أو عضو) أرسل section باسم الخطة/العضو.`;
        }
        if (c.instant) {
          // A switch/choice that saves the moment it changes: same two steps as a save button.
          const key = `${location.pathname}|fill|${fold(c.label)}|${fold(value)}|${fold(p?.section ?? "")}`;
          if (!mayPress(key, p?.confirmed)) {
            arm(key);
            await moveTo(c.radios?.[0]?.closest("fieldset") ?? c.el.closest("label") ?? c.el, "center", "armed");
            driver.note("ينتظر موافقتك: {x}", c.label);
            return `لم يتغيّر شيء بعد. «${c.label}» يُحفظ فور تغييره. اسأل المستخدم «أغيّر ${c.label} إلى ${value}؟» وبعد موافقة واضحة فقط استدعِ ui_fill بنفس البيانات مع confirmed=true.`;
          }
          armed.delete(key);
        } else armed.clear(); // the form changed: any earlier «save?» needs a fresh look
        const before = new Set(controls().map((x) => x.label));
        const r = await fill(c, value);
        if (!r.ok) return r.error;
        await settle(1500, 250);
        const fresh = Array.from(new Set(controls().filter((x) => !before.has(x.label)).map((x) => `«${x.label}»`)));
        // A search box with no button (it searches on Enter): run the search, without reloading the page.
        const url = c.form && isGetForm(c.form) && !submitOf(c.form) ? formUrl(c.form) : null;
        if (url) {
          deps.navigate(url);
          await waitPath(url);
          await settle(6000, 500);
          return `تم: «${c.label}» = «${r.shown}» وبحثت.\n${snapshot()}`;
        }
        return `تم: «${c.label}» = «${r.shown}».${fresh.length ? ` ظهرت حقول جديدة: ${fresh.join("، ")}.` : ""}`;
      }),

    ui_click: (p: { target?: string; section?: string; confirmed?: boolean }) =>
      run("يضغط: {x}", String(p?.target ?? ""), async () => {
        const target = String(p?.target ?? "").trim();
        if (!target) return "حدد نص الزر أو الرابط كما يظهر في الصفحة.";
        let b = findButton(target, p?.section);
        for (let i = 0; !b && i < 4; i++) {
          await sleep(300); // a button that turns on once the field above is filled
          b = findButton(target, p?.section);
        }
        if (!b) {
          const off = findButton(target, p?.section, true);
          if (off) return `زر «${off.text}» غير متاح الآن (غالباً ناقص حقل مطلوب).\n${snapshot()}`;
          return `ما لقيت «${target}» في الصفحة.\n${snapshot()}`;
        }
        if (b.twins > 0) {
          return `فيه ${b.twins + 1} أزرار «${b.text}» في الصفحة (واحد لكل صف/بطاقة). استدعِ ui_click مرة ثانية مع section باسم الصف أو البطاقة (مثل اسم العضو أو الخطة).`;
        }
        if (b.blocked) {
          await moveTo(b.el, "center", "armed");
          return `ما أضغط «${b.text}»: ${b.blocked}. وضّح هذا للمستخدم.`;
        }
        const key = `${location.pathname}|click|${fold(b.text)}|${fold(p?.section ?? "")}`;
        if (b.changes) {
          if (!mayPress(key, p?.confirmed)) {
            arm(key);
            await moveTo(b.el, "center", "armed");
            driver.note("ينتظر موافقتك: {x}", b.text);
            return `لم يُضغط بعد. المؤشر على زر «${b.text}». لخّص للمستخدم اللي بيصير واسأله «أضغط ${b.text}؟». بعد موافقة واضحة فقط استدعِ ui_click بنفس الزر مع confirmed=true.`;
          }
          armed.delete(key);
        }
        const prev = location.pathname;
        const getUrl = b.el instanceof HTMLButtonElement ? getFormUrl(b.el) : null;
        if (getUrl) {
          // A search/filter form: open its result without reloading the page.
          await moveTo(b.el, "center");
          driver.click();
          deps.navigate(getUrl);
          await waitPath(getUrl);
          await settle(6000, 500);
          return `ضغطت «${b.text}».\n${snapshot()}`;
        }
        const before = new Set(buttons().map((x) => x.el));
        const href = b.link ? (b.el.getAttribute("href") ?? "") : "";
        await clickEl(b.el);
        await afterClick(prev, b.el, href.startsWith("/app") ? href : undefined);
        let also = "";
        if (b.changes) {
          // The page's own «are you sure?» step (e.g. «نعم، أرسل لـ 42») right after the user's yes: press it too.
          const yes = buttons().find((x) => !before.has(x.el) && /^(نعم|yes)( |$)/.test(fold(x.text)) && !x.blocked);
          if (yes) {
            await clickEl(yes.el);
            await afterClick(location.pathname, yes.el);
            also = ` ثم «${yes.text}»`;
          }
        }
        const moved = location.pathname !== prev ? "انتقلت الصفحة.\n" : "";
        return `ضغطت «${b.text}»${also}. ${moved}${snapshot()}`;
      }),
  };
}
