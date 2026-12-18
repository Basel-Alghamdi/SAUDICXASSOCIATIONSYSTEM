"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ConversationProvider, useConversation } from "@elevenlabs/react";
import { createVoiceTools } from "./tools";

type Props = { enabled: boolean; userName: string; userRole: string };
type Line = { role: "user" | "agent"; text: string };

const MAX_SESSION_MS = 5 * 60 * 1000;
const riyadhToday = () => new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);

function MicIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="9" y="2" width="6" height="12" rx="3" />
      <path d="M5 10a7 7 0 0 0 14 0M12 17v5M8 22h8" />
    </svg>
  );
}

const fab = "fixed bottom-24 start-4 z-40 flex size-16 items-center justify-center rounded-full shadow-lg lg:bottom-8 lg:start-auto lg:end-8";

/** Floating «مساعد مدار» mic for staff on every /app page. */
export function VoiceAssistant(props: Props) {
  if (!props.enabled) {
    // Mock mode: no key/agent → open the typed form instead (no dead end).
    return (
      <Link href="/app/tickets/new" className={`${fab} flex-col bg-night-700 text-snow ring-1 ring-violet-300`} aria-label="مساعد مدار (وضع تجريبي) — طلب جديد">
        <MicIcon />
        <span className="absolute -top-2 rounded-full bg-amber-300 px-1.5 text-[10px] font-bold text-amber-950">وضع تجريبي</span>
      </Link>
    );
  }
  return (
    <ConversationProvider>
      <VoiceInner {...props} />
    </ConversationProvider>
  );
}

function VoiceInner({ userName, userRole }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const [problem, setProblem] = useState<"mic" | "connect" | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState("");
  const endTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const tools = useMemo(
    () =>
      createVoiceTools({
        fetch: (...a) => fetch(...a),
        navigate: (path) => router.push(path),
        onCreated: (number) => {
          setToast(`تم إرسال طلبك ${number}`);
          router.refresh();
          setTimeout(() => setToast(null), 6000);
        },
      }),
    [router],
  );

  const conversation = useConversation({
    clientTools: tools,
    onMessage: (m) => setLines((l) => [...l.slice(-30), { role: m.source === "user" ? "user" : "agent", text: m.message }]),
    onError: () => setProblem("connect"),
    onDisconnect: () => {
      if (endTimer.current) clearTimeout(endTimer.current);
    },
  });
  const connected = conversation.status === "connected";

  const stop = useCallback(() => {
    if (endTimer.current) clearTimeout(endTimer.current);
    conversation.endSession();
  }, [conversation]);

  useEffect(() => () => { if (endTimer.current) clearTimeout(endTimer.current); }, []);

  async function start(textOnly = false) {
    setOpen(true);
    setProblem(null);
    setLines([]);
    setStarting(true);
    setTyping(textOnly);
    if (!textOnly) {
      try {
        // Ask for the mic first so a denial gets a friendly message.
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((t) => t.stop());
      } catch {
        setProblem("mic");
        setStarting(false);
        return;
      }
    }
    try {
      const res = await fetch("/api/voice/signed-url", { cache: "no-store" });
      const body = (await res.json()) as { signedUrl?: string };
      if (!res.ok || !body.signedUrl) throw new Error("no signed url");
      conversation.startSession({
        signedUrl: body.signedUrl,
        connectionType: "websocket",
        ...(textOnly ? { textOnly: true } : {}),
        dynamicVariables: { user_name: userName, user_role: userRole, today: riyadhToday() },
      });
      endTimer.current = setTimeout(() => conversation.endSession(), MAX_SESSION_MS);
    } catch {
      setProblem("connect");
    } finally {
      setStarting(false);
    }
  }

  const state = problem
    ? null
    : starting || conversation.status === "connecting"
      ? "أجهّز المساعد…"
      : !connected
        ? "انتهت المحادثة"
        : conversation.isSpeaking
          ? "أتكلم…"
          : typing && lines.at(-1)?.role !== "user"
            ? "جاهز، اكتب لي"
            : lines.at(-1)?.role === "user"
            ? "أفكّر…"
            : "أسمعك…";

  return (
    <>
      {!open && (
        <button onClick={() => start()} className={`${fab} bg-indigo-500 text-on-accent shadow-lg active:scale-95`} aria-label="مساعد مدار الصوتي">
          <MicIcon />
        </button>
      )}

      {toast && (
        <div role="status" className="fixed inset-x-4 top-4 z-50 mx-auto max-w-sm rounded-2xl bg-mint-300 p-4 text-center font-semibold text-ink shadow-lg">
          {toast}
        </div>
      )}

      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 lg:items-center" role="dialog" aria-modal="true" aria-label="مساعد مدار">
          <div className="w-full max-w-md rounded-t-3xl bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl lg:rounded-3xl">
            <div className="flex items-center gap-3">
              <span className={`flex size-12 items-center justify-center rounded-full ${connected ? "bg-brand-100 text-cyan-300" : "bg-slate-100 text-slate-500"} ${connected && !conversation.isSpeaking ? "animate-pulse" : ""}`}>
                <MicIcon />
              </span>
              <div>
                <p className="font-bold">مساعد مدار</p>
                <p className="text-sm text-slate-600" aria-live="polite">{state ?? "تعذّر البدء"}</p>
              </div>
            </div>

            {problem === "mic" && (
              <div className="mt-4 rounded-xl bg-amber-50 p-4 text-amber-950">
                <p className="font-semibold">نحتاج إذن المايكروفون عشان نسمعك.</p>
                <p className="mt-1 text-sm">فعّل المايكروفون من إعدادات المتصفح، أو اكتب طلبك مباشرة.</p>
                <button onClick={() => start(true)} className="mt-3 me-4 inline-block font-semibold text-cyan-300 underline">كلّم المساعد بالكتابة</button>
                <Link href="/app/tickets/new" onClick={() => setOpen(false)} className="mt-3 inline-block font-semibold text-cyan-300 underline">اكتب طلب جديد</Link>
              </div>
            )}
            {problem === "connect" && (
              <div className="mt-4 rounded-xl bg-amber-50 p-4 text-amber-950">
                <p className="font-semibold">المساعد الصوتي غير متاح الآن.</p>
                <Link href="/app/tickets/new" onClick={() => setOpen(false)} className="mt-2 inline-block font-semibold text-cyan-300 underline">اكتب طلبك بدلاً من ذلك</Link>
              </div>
            )}

            {lines.length > 0 && (
              <ol className="mt-4 max-h-56 space-y-2 overflow-y-auto">
                {lines.map((l, i) => (
                  <li key={i} className={l.role === "user" ? "ms-8 rounded-2xl bg-brand-50 p-3" : "me-8 rounded-2xl bg-slate-100 p-3"}>{l.text}</li>
                ))}
              </ol>
            )}

            {connected && (
              <form
                className="mt-3 flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const t = draft.trim();
                  if (!t) return;
                  conversation.sendUserMessage(t);
                  setLines((l) => [...l.slice(-30), { role: "user", text: t }]);
                  setDraft("");
                }}
              >
                <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={typing ? "اكتب رسالتك…" : "أو اكتب هنا…"} aria-label="اكتب للمساعد" className="min-h-12 min-w-0 flex-1 rounded-2xl border border-night-700 bg-night-950 px-4" />
                <button className="min-h-12 rounded-2xl bg-indigo-500 px-4 font-black text-on-accent">إرسال</button>
              </form>
            )}
            {!connected && !starting && !problem && (
              <button onClick={() => start(true)} className="mt-3 text-sm text-cyan-300 underline">ابدأ محادثة كتابية</button>
            )}

            <button
              onClick={() => {
                stop();
                setOpen(false);
              }}
              className="mt-5 min-h-14 w-full rounded-2xl bg-rose-600 text-lg font-bold text-on-accent active:scale-[.98]"
            >
              إنهاء
            </button>
          </div>
        </div>
      )}
    </>
  );
}
