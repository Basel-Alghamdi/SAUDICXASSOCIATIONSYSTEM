"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  ArrowUp,
  AudioLines,
  Banknote,
  Hand,
  History,
  Mail,
  MessagesSquare,
  Mic,
  PhoneOff,
  Sparkles,
  Square,
  SquarePen,
  Trash2,
  TriangleAlert,
  X,
  type LucideIcon,
} from "lucide-react";
import { speechRecognition, useMadar } from "./MadarProvider";
import { richParts, type ChatLine } from "./chat";
import { relativeTime } from "./history";
import { NAV_ICONS } from "@/components/icons";
import { EmptyState, btn, cx } from "@/components/ui";
import { useI18n } from "@/lib/i18n/client";

/** An icon per starter prompt (suggestionsFor in ./chat), matching the menu's icons where there is one. */
const SUGGESTION_ICONS: Record<string, LucideIcon> = {
  "وش وضع الجمعية اليوم؟": NAV_ICONS.dashboard,
  "مين الأعضاء المعرضين للمغادرة؟": NAV_ICONS.monitoring,
  "وش الطلبات اللي تنتظر اعتمادي؟": NAV_ICONS.tickets,
  "أرسل إيميل لكل الأعضاء الفاعلين": Mail,
  "أبغى أطلب تعديل على المنصة": NAV_ICONS.new,
  "وش الفعاليات القادمة؟": NAV_ICONS.events,
  "وش طلباتي؟": NAV_ICONS.mine,
  "مين أعضاء مجلس الإدارة؟": NAV_ICONS.members,
  "كم الإيرادات هذه السنة؟": Banknote,
};

/** The home page: a chat with «مدار». Type, dictate (speech → text) or call (speech ↔ speech, Noor's voice). */
export function MadarChat({ userName, suggestions }: { userName: string; suggestions: string[] }) {
  const m = useMadar();
  const { t } = useI18n();
  const first = userName.split(" ")[0];
  const bottom = useRef<HTMLDivElement>(null);
  const count = m?.lines.length ?? 0;
  const [panel, setPanel] = useState(false); // phones and tablets: the earlier chats in a side panel
  const opener = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [count, m?.status]);
  useEffect(() => {
    if (!panel) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      setPanel(false);
      opener.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [panel]);

  if (!m) return null;
  const empty = m.lines.length === 0;
  const closePanel = () => {
    setPanel(false);
    opener.current?.focus();
  };
  const note = <p className="text-center text-xs text-fg-3">{t("مدار يقدر يغلط. راجع النتيجة قبل ما تعتمدها.")}</p>;
  // The composer keeps the same place in the tree (second child of the chat column), so a draft or a dictation
  // survives the switch from the greeting (composer right under it) to the conversation (composer at the bottom).
  return (
    // `madar-home` makes the app shell fit the screen (globals.css): only the conversation scrolls.
    // Wide screens: the earlier chats in a narrow column on the inline-end side, so the chat stays the focus.
    <div data-madar-panel data-madar-ignore className="madar-home flex min-h-0 w-full flex-1 flex-col xl:flex-row xl:gap-6">
      {m.enabled && (
        <div className="flex shrink-0 items-center justify-between gap-2 px-2 pb-1 xl:hidden">
          <button
            ref={opener}
            type="button"
            onClick={() => setPanel(true)}
            aria-haspopup="dialog"
            aria-expanded={panel}
            className={cx(btn.ghost, btn.sm, "-ms-3 text-fg-2")}
          >
            <History aria-hidden className="size-4" strokeWidth={1.75} />
            {t("المحادثات السابقة")}
          </button>
          <NewChatButton className={btn.sm} />
        </div>
      )}
      <div className={cx("mx-auto flex min-h-0 w-full max-w-[736px] flex-1 flex-col px-2", empty && "gap-7 overflow-y-auto py-4")}>
        {empty ? (
          <div className="mt-auto flex flex-col items-center gap-3 text-center">
            <span aria-hidden className="flex size-12 items-center justify-center rounded-xl bg-selected text-fg-brand">
              <Sparkles className="size-6" strokeWidth={1.75} />
            </span>
            <h1 className="page-header__title">{t("أهلاً {name}، معك مدار", { name: first })}</h1>
            <p className="max-w-[520px] text-[15px] leading-[26px] text-fg-2">
              {t("اسألني عن أي شيء في الجمعية، أو قل لي وش تبغى أسوي لك. تقدر تكتب، أو تملي بصوتك، أو تكلمني مكالمة.")}
            </p>
          </div>
        ) : (
          <div className="-mx-2 min-h-0 flex-1 overflow-y-auto px-2">
            <Transcript lines={m.lines} status={m.status} />
            <div ref={bottom} />
          </div>
        )}
        <div className="shrink-0 space-y-2">
          {!m.enabled ? (
            <p className="rounded-xl bg-warning-bg p-4 text-warning-fg">
              {t("«مدار» غير مفعّل حالياً (وضع تجريبي). استخدم الصفحات من القائمة، أو")} <Link href="/app/tickets/new" className="font-medium underline">{t("اكتب طلب تطوير")}</Link>.
            </p>
          ) : (
            <Composer />
          )}
          {!empty && note}
        </div>
        {empty && (
          <div className="mb-auto flex flex-col gap-7">
            {m.enabled && suggestions.length > 0 && (
              <div className="flex flex-col gap-2.5">
                <p className="text-[13px] leading-5 text-fg-3">{t("جرّب")}</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {suggestions.map((s) => {
                    const Icon = SUGGESTION_ICONS[s] ?? Sparkles;
                    return (
                      <button
                        key={s}
                        type="button"
                        onClick={() => m.send(t(s))}
                        className="flex min-h-[52px] items-center gap-3 rounded-[10px] border border-line bg-surface px-4 py-2 text-start text-sm text-fg transition-colors hover:border-line-input hover:bg-subtle"
                      >
                        <Icon aria-hidden className="size-[18px] shrink-0 text-fg-3" strokeWidth={1.75} />
                        <span>{t(s)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            {note}
          </div>
        )}
      </div>
      {m.enabled && (
        <aside aria-labelledby="madar-history" className="hidden w-[264px] shrink-0 flex-col gap-4 border-s border-line ps-5 xl:flex">
          <NewChatButton className="w-full" />
          <h2 id="madar-history" className="nav-group__label -mb-2 px-0">{t("المحادثات السابقة")}</h2>
          <ChatHistory labelledBy="madar-history" />
        </aside>
      )}
      {panel && (
        <>
          <div aria-hidden className="fixed inset-0 z-40 bg-black/40" onClick={closePanel} />
          <div role="dialog" aria-modal="true" aria-labelledby="madar-history-panel" className="side-panel flex w-[min(360px,88vw)] flex-col gap-4 p-4 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 id="madar-history-panel" className="card__title">{t("المحادثات السابقة")}</h2>
              <button type="button" onClick={closePanel} autoFocus aria-label={t("إغلاق")} className={cx(btn.ghost, btn.sm, "w-8 px-0 text-fg-2")}>
                <X aria-hidden className="size-4" strokeWidth={1.75} />
              </button>
            </div>
            <NewChatButton className="w-full" onDone={() => setPanel(false)} />
            <ChatHistory labelledBy="madar-history-panel" onPick={() => setPanel(false)} />
          </div>
        </>
      )}
    </div>
  );
}

/** «محادثة جديدة»: ends what is running and starts an empty chat (the old one stays in the list). */
function NewChatButton({ className, onDone }: { className?: string; onDone?: () => void }) {
  const m = useMadar();
  const { t } = useI18n();
  if (!m) return null;
  return (
    <button
      type="button"
      onClick={() => {
        m.newChat();
        onDone?.();
      }}
      className={cx(btn.secondary, className)}
    >
      <SquarePen aria-hidden className="size-4" strokeWidth={1.75} />
      {t("محادثة جديدة")}
    </button>
  );
}

// "5 minutes ago" moves on by itself: a clock that ticks once a minute.
const minuteClock = {
  subscribe(onTick: () => void) {
    const i = setInterval(onTick, 30_000);
    return () => clearInterval(i);
  },
  now: () => Math.floor(Date.now() / 60_000) * 60_000,
};

/** The earlier chats, newest first: open one, or delete it (asks first, in the row itself). */
function ChatHistory({ labelledBy, onPick }: { labelledBy: string; onPick?: () => void }) {
  const m = useMadar();
  const { t, intl } = useI18n();
  const [confirming, setConfirming] = useState<string | null>(null);
  const trash = useRef(new Map<string, HTMLButtonElement>());
  const box = useRef<HTMLElement>(null);
  const now = useSyncExternalStore(minuteClock.subscribe, minuteClock.now, () => 0);
  const rtf = useMemo(() => new Intl.RelativeTimeFormat(intl, { numeric: "auto" }), [intl]);
  if (!m) return null;

  const cancel = (id: string) => {
    setConfirming(null);
    requestAnimationFrame(() => trash.current.get(id)?.focus());
  };
  const remove = (id: string) => {
    setConfirming(null);
    m.deleteChat(id);
    box.current?.focus();
  };

  return (
    <section ref={box} tabIndex={-1} aria-labelledby={labelledBy} className="flex min-h-0 flex-1 flex-col outline-none">
      {m.conversations.length === 0 ? (
        <EmptyState title={t("لا توجد محادثات سابقة")} icon={<MessagesSquare aria-hidden className="size-5" strokeWidth={1.75} />}>
          {t("محادثاتك مع مدار تُحفظ هنا على هذا الجهاز.")}
        </EmptyState>
      ) : (
        <ul className="-mx-1 flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-1">
          {m.conversations.map((c) => {
            const title = c.title || t("محادثة");
            const current = c.id === m.currentId;
            if (confirming === c.id) {
              return (
                <li
                  key={c.id}
                  onKeyDown={(e) => {
                    if (e.key !== "Escape") return;
                    e.preventDefault();
                    cancel(c.id);
                  }}
                  className="flex min-h-14 items-center gap-2 rounded-lg bg-danger-bg px-3"
                >
                  <p className="min-w-0 flex-1 text-sm font-medium text-danger-fg">{t("حذف المحادثة؟")}</p>
                  <button type="button" onClick={() => remove(c.id)} className={cx(btn.danger, btn.sm, "px-3")}>
                    {t("حذف")}
                  </button>
                  <button type="button" autoFocus onClick={() => cancel(c.id)} className={cx(btn.secondary, btn.sm, "px-3")}>
                    {t("إلغاء")}
                  </button>
                </li>
              );
            }
            const { value, unit } = relativeTime(c.updatedAt, now || c.updatedAt);
            return (
              <li key={c.id} className="group relative">
                <button
                  type="button"
                  aria-current={current ? "true" : undefined}
                  onClick={() => {
                    m.openChat(c.id);
                    onPick?.();
                  }}
                  className={cx(
                    "flex min-h-14 w-full flex-col items-start justify-center gap-0.5 rounded-lg py-2 pe-11 ps-3 text-start transition-colors",
                    current ? "bg-selected" : "hover:bg-hover",
                  )}
                >
                  <span className={cx("w-full truncate text-sm font-medium", current ? "text-fg-brand" : "text-fg")}>{title}</span>
                  <span className="text-xs text-fg-3">{rtf.format(value, unit)}</span>
                </button>
                <button
                  type="button"
                  ref={(el) => {
                    if (el) trash.current.set(c.id, el);
                    else trash.current.delete(c.id);
                  }}
                  onClick={() => setConfirming(c.id)}
                  aria-label={t("حذف المحادثة: {title}", { title })}
                  title={t("حذف المحادثة")}
                  className="absolute end-1.5 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-lg text-fg-3 transition-opacity hover:bg-danger-bg hover:text-danger-fg focus-visible:opacity-100 group-hover:opacity-100 pointer-fine:opacity-0"
                >
                  <Trash2 aria-hidden className="size-4" strokeWidth={1.75} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function Transcript({ lines, status, compact = false }: { lines: ChatLine[]; status: string | null; compact?: boolean }) {
  const { t } = useI18n();
  return (
    <ol className={compact ? "space-y-3" : "space-y-5 pb-4 pt-2"} aria-live="polite">
      {lines.map((l, i) =>
        l.role === "user" ? (
          <li key={i} className="flex justify-start">
            <p className="max-w-[85%] whitespace-pre-line rounded-2xl rounded-ss-md border border-line bg-surface px-4 py-2.5 text-fg">{l.text}</p>
          </li>
        ) : (
          <li key={i} className="flex gap-3">
            <span aria-hidden className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-selected text-fg-brand">
              <Sparkles className="size-4" strokeWidth={1.75} />
            </span>
            <p className="max-w-[85%] whitespace-pre-line pt-1 leading-relaxed text-fg">
              {richParts(l.text).map((part, j) => (part.bold ? <strong key={j} className="font-semibold">{part.text}</strong> : <span key={j}>{part.text}</span>))}
            </p>
          </li>
        ),
      )}
      {status && (
        <li className="flex items-center gap-3 text-sm text-fg-3">
          <span aria-hidden className="flex size-8 items-center justify-center rounded-lg bg-hover">
            <span className="size-2 animate-pulse rounded-full bg-action" />
          </span>
          {t(status)}
        </li>
      )}
    </ol>
  );
}

/**
 * Message box with dictation and the call button; shows the call controls while a call is on.
 * Full (home): textarea on top, «إملاء» and «مكالمة صوتية» under it, send at the end. Compact (the docked panel): one row.
 */
export function Composer({ compact = false }: { compact?: boolean }) {
  const m = useMadar();
  const [draft, setDraft] = useState("");
  const [dictating, setDictating] = useState(false);
  const recObj = useRef<{ stop: () => void; abort: () => void } | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const { t, locale } = useI18n();

  useEffect(() => () => recObj.current?.abort(), []);
  if (!m) return null;

  const submit = () => {
    if (!draft.trim()) return;
    m.send(draft);
    setDraft("");
  };

  const toggleDictation = () => {
    if (dictating) {
      recObj.current?.stop();
      return;
    }
    const R = speechRecognition();
    if (!R) return;
    const r = new R();
    r.lang = locale === "en" ? "en-US" : "ar-SA";
    r.interimResults = true;
    r.continuous = false;
    const base = draft ? `${draft.trim()} ` : "";
    r.onresult = (e) => {
      let said = "";
      for (let i = 0; i < e.results.length; i++) said += e.results[i][0].transcript;
      setDraft(base + said);
    };
    r.onerror = () => setDictating(false);
    r.onend = () => {
      setDictating(false);
      recObj.current = null;
      input.current?.focus();
    };
    recObj.current = r;
    setDictating(true);
    r.start();
  };

  // The same box holds the message form or the call, so starting a call doesn't resize anything on the page.
  const box = cx(
    "flex border bg-surface transition-colors",
    compact ? "rounded-xl border-line-input p-1.5" : "min-h-[138px] flex-col gap-2 rounded-2xl border-line-input p-3 shadow-float",
  );
  const iconBtn = "flex size-9 shrink-0 items-center justify-center";
  const send = (
    <button
      type="submit"
      disabled={!draft.trim() || m.starting}
      aria-label={t("إرسال")}
      className={cx(iconBtn, "rounded-[10px] bg-action text-on-accent hover:bg-action-hover disabled:cursor-not-allowed disabled:bg-muted disabled:text-fg-disabled")}
    >
      <ArrowUp aria-hidden className="size-[18px]" strokeWidth={2} />
    </button>
  );

  return (
    <div className="space-y-2">
      {m.problem && (
        <p role="alert" className="flex items-center justify-between gap-2 rounded-lg bg-warning-bg px-4 py-2 text-sm text-warning-fg">
          <span className="flex items-center gap-2">
            <TriangleAlert aria-hidden className="size-4 shrink-0" strokeWidth={1.75} />
            {t(m.problem)}
          </span>
          <button type="button" onClick={m.clearProblem} className="shrink-0 font-medium underline">{t("حسناً")}</button>
        </p>
      )}
      {m.inCall ? (
        <div className={box}>
          <div className="flex flex-1 items-center gap-3">
            <span aria-hidden className={cx("flex size-10 shrink-0 items-center justify-center rounded-lg bg-selected text-fg-brand", !m.speaking && "animate-pulse")}>
              <AudioLines className="size-5" strokeWidth={1.75} />
            </span>
            <p className="min-w-0 flex-1 truncate font-medium" aria-live="polite">{m.heard || (m.status ? t(m.status) : t("مكالمة مع مدار"))}</p>
            {m.speaking && (
              <button type="button" onClick={m.interrupt} className="btn btn--secondary btn--sm shrink-0">
                <Hand aria-hidden className="size-4" strokeWidth={1.75} /> {t("قاطع")}
              </button>
            )}
            <button type="button" onClick={m.endCall} className="btn btn--danger btn--sm shrink-0">
              <PhoneOff aria-hidden className="size-4" strokeWidth={1.75} /> {t("إنهاء")}
            </button>
          </div>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className={cx(box, compact && "items-end gap-1", "focus-within:border-action")}
        >
          <textarea
            ref={input}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                submit();
              }
            }}
            rows={compact ? 1 : 2}
            placeholder={dictating ? t("أسمعك… تكلّم") : compact ? t("اكتب لمدار…") : t("اكتب لمدار… مثلاً: مين أعضاء المجلس؟")}
            aria-label={t("رسالتك لمدار")}
            className={cx(
              "max-h-40 resize-none bg-transparent text-[15px] leading-6 text-fg outline-none placeholder:text-fg-3 focus-visible:outline-none [field-sizing:content]",
              compact ? "min-h-9 flex-1 px-2.5 py-1.5" : "min-h-[68px] w-full px-2 py-1.5",
            )}
          />
          {compact ? (
            <>
              <button type="button" onClick={toggleDictation} aria-pressed={dictating} aria-label={dictating ? t("إيقاف الإملاء") : t("إملاء صوتي")} title={t("إملاء صوتي")} className={cx(iconBtn, "rounded-lg", dictating ? "bg-danger-bg text-danger-fg" : "text-fg-3 hover:bg-hover hover:text-fg")}>
                {dictating ? <Square aria-hidden className="size-4" /> : <Mic aria-hidden className="size-[18px]" strokeWidth={1.75} />}
              </button>
              <button type="button" onClick={m.startCall} disabled={m.starting} aria-label={t("مكالمة صوتية مع مدار")} title={t("مكالمة صوتية")} className={cx(iconBtn, "rounded-lg text-fg-3 hover:bg-hover hover:text-fg disabled:opacity-50")}>
                <AudioLines aria-hidden className="size-[18px]" strokeWidth={1.75} />
              </button>
              {send}
            </>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={toggleDictation}
                  aria-pressed={dictating}
                  aria-label={dictating ? t("إيقاف الإملاء") : t("إملاء صوتي")}
                  className={cx("btn h-9 px-2.5 text-[13px]", dictating ? "bg-danger-bg text-danger-fg" : "text-fg-2 hover:bg-hover")}
                >
                  {dictating ? <Square aria-hidden className="size-4" /> : <Mic aria-hidden className="size-[18px]" strokeWidth={1.75} />}
                  {t("إملاء")}
                </button>
                <button
                  type="button"
                  onClick={m.startCall}
                  disabled={m.starting}
                  aria-busy={m.starting}
                  aria-label={t("مكالمة صوتية مع مدار")}
                  className="btn h-9 px-2.5 text-[13px] text-fg-2 hover:bg-hover disabled:bg-transparent"
                >
                  <AudioLines aria-hidden className="size-[18px]" strokeWidth={1.75} />
                  {t("مكالمة صوتية")}
                </button>
              </div>
              {send}
            </div>
          )}
        </form>
      )}
    </div>
  );
}
