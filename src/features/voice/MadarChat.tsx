"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowUp, AudioLines, Hand, Mic, PhoneOff, Sparkles, Square } from "lucide-react";
import { speechRecognition, useMadar } from "./MadarProvider";
import type { ChatLine } from "./chat";

/** The home page: a chat with «مدار». Type, dictate (speech → text) or call (speech ↔ speech, Noor's voice). */
export function MadarChat({ userName, suggestions }: { userName: string; suggestions: string[] }) {
  const m = useMadar();
  const first = userName.split(" ")[0];
  const bottom = useRef<HTMLDivElement>(null);
  const count = m?.lines.length ?? 0;
  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [count, m?.status]);

  if (!m) return null;
  return (
    <div className="mx-auto flex min-h-[calc(100dvh-13rem)] w-full max-w-3xl flex-col lg:min-h-[calc(100dvh-6rem)]">
      <div className="flex-1">
        {m.lines.length === 0 ? (
          <div className="flex flex-col items-center pt-[12vh] text-center">
            <span className="flex size-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-300 ring-1 ring-inset ring-brand-200">
              <Sparkles aria-hidden className="size-7" strokeWidth={1.5} />
            </span>
            <h1 className="mt-4 text-2xl font-bold sm:text-3xl">أهلاً {first}، معك مدار</h1>
            <p className="mt-2 max-w-md text-mist">اسألني عن أي شيء في الجمعية، أو قل لي وش تبغى أسوي لك. تقدر تكتب، أو تملي بصوتك، أو تكلمني مكالمة.</p>
            {m.enabled && (
              <div className="mt-6 flex max-w-2xl flex-wrap justify-center gap-2">
                {suggestions.map((s) => (
                  <button key={s} onClick={() => m.send(s)} className="min-h-10 rounded-xl border border-slate-200 bg-night-900 px-3 text-sm text-slate-700 transition hover:border-brand-500 hover:text-snow">
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <Transcript lines={m.lines} status={m.status} />
        )}
      </div>
      <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 bg-night-950 pb-2 pt-2 lg:bottom-0 lg:pb-4">
        {!m.enabled ? (
          <p className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-800">
            «مدار» غير مفعّل حالياً (وضع تجريبي). استخدم الصفحات من القائمة، أو <Link href="/app/tickets/new" className="font-semibold underline">اكتب طلب تطوير</Link>.
          </p>
        ) : (
          <Composer />
        )}
        <div ref={bottom} />
      </div>
    </div>
  );
}

export function Transcript({ lines, status, compact = false }: { lines: ChatLine[]; status: string | null; compact?: boolean }) {
  return (
    <ol className={compact ? "space-y-3" : "space-y-4 pb-4 pt-2"} aria-live="polite">
      {lines.map((l, i) =>
        l.role === "user" ? (
          <li key={i} className="flex justify-start">
            <p className="max-w-[85%] whitespace-pre-line rounded-2xl rounded-ss-md bg-brand-50 px-4 py-2.5 ring-1 ring-inset ring-brand-200">{l.text}</p>
          </li>
        ) : (
          <li key={i} className="flex gap-3">
            <span aria-hidden className="mt-1 flex size-8 shrink-0 items-center justify-center rounded-lg bg-indigo-500 text-on-accent">
              <Sparkles className="size-4" />
            </span>
            <p className="max-w-[85%] whitespace-pre-line pt-1 leading-relaxed">{l.text}</p>
          </li>
        ),
      )}
      {status && (
        <li className="flex items-center gap-3 text-sm text-mist">
          <span aria-hidden className="flex size-8 items-center justify-center rounded-lg bg-slate-100">
            <span className="size-2 animate-pulse rounded-full bg-indigo-500" />
          </span>
          {status}
        </li>
      )}
    </ol>
  );
}

/** Message box with dictation and the call button; shows the call controls while a call is on. */
export function Composer() {
  const m = useMadar();
  const [draft, setDraft] = useState("");
  const [dictating, setDictating] = useState(false);
  const recObj = useRef<{ stop: () => void; abort: () => void } | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);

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
    r.lang = "ar-SA";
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

  return (
    <div className="space-y-2">
      {m.problem && (
        <p role="alert" className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-800">
          {m.problem}
          <button onClick={m.clearProblem} className="text-amber-700 underline">حسناً</button>
        </p>
      )}
      {m.inCall ? (
        <div className="flex items-center gap-3 rounded-2xl border border-brand-200 bg-brand-50 p-3">
          <span className={`flex size-11 shrink-0 items-center justify-center rounded-xl bg-indigo-500 text-on-accent ${m.speaking ? "" : "animate-pulse"}`}>
            <AudioLines aria-hidden className="size-5" />
          </span>
          <p className="min-w-0 flex-1 truncate font-medium" aria-live="polite">{m.heard || m.status || "مكالمة مع مدار"}</p>
          {m.speaking && (
            <button onClick={m.interrupt} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-night-900 px-3 text-sm font-semibold">
              <Hand aria-hidden className="size-4" /> قاطع
            </button>
          )}
          <button onClick={m.endCall} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-rose-600 px-4 font-semibold text-on-accent">
            <PhoneOff aria-hidden className="size-4" /> إنهاء
          </button>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className="flex items-end gap-1.5 rounded-2xl border border-slate-200 bg-night-900 p-2 shadow-sm focus-within:border-brand-500"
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
            rows={1}
            placeholder={dictating ? "أسمعك… تكلّم" : "اكتب لمدار… مثلاً: مين أعضاء المجلس؟"}
            aria-label="رسالتك لمدار"
            className="max-h-40 min-h-11 flex-1 resize-none bg-transparent px-3 py-2.5 outline-none focus-visible:outline-none [field-sizing:content]"
          />
          <button type="button" onClick={toggleDictation} aria-pressed={dictating} aria-label={dictating ? "إيقاف الإملاء" : "إملاء صوتي"} title="إملاء صوتي" className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${dictating ? "bg-rose-100 text-rose-700" : "text-mist hover:bg-slate-100 hover:text-snow"}`}>
            {dictating ? <Square aria-hidden className="size-4" /> : <Mic aria-hidden className="size-5" strokeWidth={1.75} />}
          </button>
          <button type="button" onClick={m.startCall} disabled={m.starting} aria-label="مكالمة صوتية مع مدار" title="مكالمة صوتية" className="flex size-11 shrink-0 items-center justify-center rounded-xl text-mist hover:bg-slate-100 hover:text-snow disabled:opacity-50">
            <AudioLines aria-hidden className="size-5" strokeWidth={1.75} />
          </button>
          <button disabled={!draft.trim() || m.starting} aria-label="إرسال" className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-indigo-500 text-on-accent transition hover:bg-brand-800 disabled:opacity-40">
            <ArrowUp aria-hidden className="size-5" />
          </button>
        </form>
      )}
    </div>
  );
}
