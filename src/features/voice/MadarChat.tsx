"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowUp, AudioLines, Banknote, Hand, Mail, Mic, PhoneOff, Sparkles, Square, TriangleAlert, type LucideIcon } from "lucide-react";
import { speechRecognition, useMadar } from "./MadarProvider";
import { richParts, type ChatLine } from "./chat";
import { NAV_ICONS } from "@/components/icons";
import { cx } from "@/components/ui";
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
  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [count, m?.status]);

  if (!m) return null;
  const empty = m.lines.length === 0;
  const note = <p className="text-center text-xs text-fg-3">{t("مدار يقدر يغلط. راجع النتيجة قبل ما تعتمدها.")}</p>;
  // The composer keeps the same place in the tree (second child), so a draft or a dictation survives the switch
  // from the greeting (composer right under it) to the conversation (composer at the bottom).
  return (
    // `madar-home` makes the app shell fit the screen (globals.css): only the conversation scrolls.
    <div
      data-madar-panel
      data-madar-ignore
      className={cx("madar-home mx-auto flex min-h-0 w-full max-w-[736px] flex-1 flex-col px-2", empty && "gap-7 overflow-y-auto py-4")}
    >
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
