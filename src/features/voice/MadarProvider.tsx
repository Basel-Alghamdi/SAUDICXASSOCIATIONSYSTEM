"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ConversationProvider, useConversation } from "@elevenlabs/react";
import { createVoiceTools } from "./tools";
import { historyContext, type ChatLine } from "./chat";

/**
 * One «مدار» conversation for the whole app. It lives in the /app layout, so it keeps going when «مدار»
 * opens another page. The agent always runs in text mode; a voice call adds the browser's speech-to-text
 * in front and reads the answers aloud with the Noor voice (/api/voice/tts).
 */
type Madar = {
  enabled: boolean;
  lines: ChatLine[];
  status: string | null;
  problem: string | null;
  starting: boolean;
  inCall: boolean;
  speaking: boolean;
  heard: string;
  send: (text: string) => void;
  startCall: () => void;
  endCall: () => void;
  interrupt: () => void;
  clearProblem: () => void;
};

const Ctx = createContext<Madar | null>(null);
export const useMadar = () => useContext(Ctx);

type Props = { enabled: boolean; userName: string; userRole: string; children: ReactNode };

const MAX_SESSION_MS = 15 * 60 * 1000;
const riyadhToday = () => new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);
const SILENCE = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";

type Rec = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
export function speechRecognition(): (new () => Rec) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function MadarProvider(props: Props) {
  if (!props.enabled) {
    const off: Madar = {
      enabled: false, lines: [], status: null, problem: null, starting: false, inCall: false, speaking: false, heard: "",
      send: () => {}, startCall: () => {}, endCall: () => {}, interrupt: () => {}, clearProblem: () => {},
    };
    return <Ctx.Provider value={off}>{props.children}</Ctx.Provider>;
  }
  return (
    <ConversationProvider>
      <Live {...props} />
    </ConversationProvider>
  );
}

function Live({ userName, userRole, children }: Props) {
  const router = useRouter();
  const [lines, setLines] = useState<ChatLine[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [busy, setBusy] = useState(0);
  const [inCall, setInCall] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState("");

  const linesRef = useRef<ChatLine[]>([]);
  const pending = useRef<string | null>(null);
  const endTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const call = useRef(false);
  const waiting = useRef(false); // a user turn was sent and the answer hasn't been spoken yet
  const busyRef = useRef(0);
  const queue = useRef<string[]>([]);
  const playing = useRef(false);
  const audio = useRef<HTMLAudioElement | null>(null);
  const rec = useRef<Rec | null>(null);
  const listenRef = useRef<() => void>(() => {});

  const add = useCallback((l: ChatLine) => {
    setLines((prev) => {
      const last = prev.at(-1);
      if (l.role === "user" && last?.role === "user" && last.text === l.text) return prev; // echo of a typed message
      const next = [...prev.slice(-80), l];
      linesRef.current = next;
      return next;
    });
  }, []);

  // ---------- speaking (Noor) ----------
  const playNext = useCallback(async () => {
    const el = audio.current;
    if (!el || !call.current) {
      playing.current = false;
      return;
    }
    const text = queue.current.shift();
    if (!text) {
      playing.current = false;
      setSpeaking(false);
      if (busyRef.current === 0) {
        waiting.current = false;
        listenRef.current();
      }
      return;
    }
    playing.current = true;
    setSpeaking(true);
    try {
      const res = await fetch("/api/voice/tts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) });
      if (!res.ok) throw new Error("tts");
      const url = URL.createObjectURL(await res.blob());
      if (!call.current) {
        playing.current = false;
        return URL.revokeObjectURL(url);
      }
      el.src = url;
      el.onended = () => {
        URL.revokeObjectURL(url);
        void playNext();
      };
      await el.play();
    } catch {
      void playNext();
    }
  }, []);

  const speak = useCallback(
    (text: string) => {
      if (!call.current) return;
      const r = rec.current; // stop listening so we don't hear ourselves
      rec.current = null;
      r?.abort();
      setListening(false);
      setHeard("");
      queue.current.push(text);
      if (!playing.current) void playNext();
    },
    [playNext],
  );

  // ---------- the agent (text mode) ----------
  const tools = useMemo(() => {
    const raw = createVoiceTools({ fetch: (...a) => fetch(...a), navigate: (path) => router.push(path), onCreated: () => router.refresh() });
    return Object.fromEntries(
      Object.entries(raw).map(([name, fn]) => [
        name,
        async (p: never) => {
          busyRef.current++;
          setBusy((n) => n + 1);
          try {
            return await (fn as (p: never) => Promise<string>)(p);
          } finally {
            busyRef.current--;
            setBusy((n) => n - 1);
          }
        },
      ]),
    ) as typeof raw;
  }, [router]);

  const conversation = useConversation({
    clientTools: tools,
    onMessage: (m) => {
      const role = m.source === "user" ? "user" : "agent";
      add({ role, text: m.message });
      if (role === "agent") speak(m.message);
    },
    onError: () => setProblem("تعذّر الاتصال بمدار. حاول مرة ثانية."),
    onDisconnect: () => {
      if (endTimer.current) clearTimeout(endTimer.current);
    },
  });
  const connected = conversation.status === "connected";

  const open = useCallback(async () => {
    setProblem(null);
    setStarting(true);
    try {
      const res = await fetch("/api/voice/signed-url", { cache: "no-store" });
      const body = (await res.json().catch(() => ({}))) as { signedUrl?: string };
      if (!res.ok || !body.signedUrl) throw new Error("no signed url");
      conversation.startSession({
        signedUrl: body.signedUrl,
        connectionType: "websocket",
        textOnly: true,
        overrides: { agent: { firstMessage: "" }, conversation: { textOnly: true } },
        dynamicVariables: { user_name: userName, user_role: userRole, today: riyadhToday() },
      });
      if (endTimer.current) clearTimeout(endTimer.current);
      endTimer.current = setTimeout(() => conversation.endSession(), MAX_SESSION_MS);
      return true;
    } catch {
      setProblem("تعذّر الاتصال بمدار. حاول مرة ثانية.");
      return false;
    } finally {
      setStarting(false);
    }
  }, [conversation, userName, userRole]);

  // The message that opened a session is sent once connected, with the earlier chat as context.
  useEffect(() => {
    if (!connected || !pending.current) return;
    const text = pending.current;
    pending.current = null;
    const ctx = historyContext(linesRef.current.slice(0, -1));
    const t = setTimeout(() => {
      if (ctx) conversation.sendContextualUpdate(ctx);
      conversation.sendUserMessage(text);
    }, 250);
    return () => clearTimeout(t);
  }, [connected, conversation]);

  const send = useCallback(
    (text: string) => {
      const t = text.trim();
      if (!t) return;
      add({ role: "user", text: t });
      waiting.current = true;
      if (conversation.status === "connected") {
        conversation.sendUserMessage(t);
        return;
      }
      pending.current = t;
      void open().then((ok) => {
        if (!ok) pending.current = null;
      });
    },
    [add, conversation, open],
  );

  // ---------- listening (browser speech-to-text) ----------
  const listen = useCallback(() => {
    if (!call.current || waiting.current || playing.current) return;
    const R = speechRecognition();
    if (!R) return;
    rec.current?.abort();
    const r = new R();
    r.lang = "ar-SA";
    r.interimResults = true;
    r.continuous = false;
    let said = "";
    r.onresult = (e) => {
      said = "";
      for (let i = 0; i < e.results.length; i++) said += e.results[i][0].transcript;
      setHeard(said);
    };
    r.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        setProblem("نحتاج إذن المايكروفون للمكالمة. فعّله من إعدادات المتصفح.");
        call.current = false;
        setInCall(false);
      }
    };
    r.onend = () => {
      if (rec.current !== r) return; // replaced or aborted on purpose
      rec.current = null;
      setListening(false);
      setHeard("");
      if (!call.current) return;
      if (said.trim()) send(said);
      else setTimeout(() => listenRef.current(), 150); // silence: keep listening
    };
    rec.current = r;
    setListening(true);
    try {
      r.start();
    } catch {
      setListening(false);
    }
  }, [send]);
  useEffect(() => {
    listenRef.current = listen;
  }, [listen]);

  // When a tool finishes and nothing else is queued, go back to listening.
  useEffect(() => {
    if (busy === 0 && inCall && !speaking && !waiting.current && !playing.current && !rec.current) listenRef.current();
  }, [busy, inCall, speaking]);

  const startCall = useCallback(() => {
    if (!speechRecognition()) {
      setProblem("المكالمة الصوتية تحتاج متصفح Chrome أو Safari. تقدر تكتب لمدار هنا.");
      return;
    }
    // Unlock audio playback inside the click (iPhone needs this).
    if (!audio.current) audio.current = new Audio();
    audio.current.src = SILENCE;
    void audio.current.play().catch(() => {});
    setProblem(null);
    call.current = true;
    waiting.current = false;
    queue.current = [];
    setInCall(true);
    if (conversation.status !== "connected") void open();
    speak(linesRef.current.length ? "تفضل، أسمعك." : `هلا ${userName.split(" ")[0]}، معك مدار. تفضل.`);
  }, [conversation.status, open, speak, userName]);

  const endCall = useCallback(() => {
    call.current = false;
    waiting.current = false;
    queue.current = [];
    playing.current = false;
    const r = rec.current;
    rec.current = null;
    r?.abort();
    audio.current?.pause();
    setInCall(false);
    setSpeaking(false);
    setListening(false);
    setHeard("");
  }, []);

  const interrupt = useCallback(() => {
    queue.current = [];
    playing.current = false;
    audio.current?.pause();
    setSpeaking(false);
    waiting.current = false;
    listenRef.current();
  }, []);

  useEffect(
    () => () => {
      if (endTimer.current) clearTimeout(endTimer.current);
      call.current = false;
      rec.current?.abort();
      audio.current?.pause();
    },
    [],
  );

  const status =
    starting || conversation.status === "connecting"
      ? "أتصل بمدار…"
      : busy > 0
        ? "مدار يبحث في المنصة…"
        : inCall && speaking
          ? "مدار يتكلم…"
          : inCall && listening
            ? "أسمعك…"
            : lines.at(-1)?.role === "user"
              ? "مدار يفكّر…"
              : null;

  const value: Madar = {
    enabled: true,
    lines,
    status,
    problem,
    starting,
    inCall,
    speaking,
    heard,
    send,
    startCall,
    endCall,
    interrupt,
    clearProblem: () => setProblem(null),
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
