"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ConversationProvider, useConversation } from "@elevenlabs/react";
import { createVoiceTools } from "./tools";
import { createUiTools } from "./driver/tools";
import { driver } from "./driver/store";
import { historyContext, type ChatLine } from "./chat";
import { LAST_PAGE_KEY, isNeutralPage } from "@/lib/pageContext";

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

type Props = { enabled: boolean; userId: string; userName: string; userRole: string; children: ReactNode };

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

function Live({ userId, userName, userRole, children }: Props) {
  const storeKey = `madar:chat:${userId}`; // per user: a shared laptop never shows the previous person's chat
  const router = useRouter();
  const [lines, setLines] = useState<ChatLine[]>([]);
  // Keep the conversation for this browser tab (it survives a reload; a new tab starts fresh).
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    try {
      const saved = JSON.parse(sessionStorage.getItem(storeKey) ?? "[]") as ChatLine[];
      if (Array.isArray(saved) && saved.length) {
        linesRef.current = saved.slice(-80);
        setLines(linesRef.current);
      }
    } catch {}
  }, [storeKey]);
  useEffect(() => {
    try {
      sessionStorage.removeItem("madar:chat"); // older, unscoped key
      sessionStorage.setItem(storeKey, JSON.stringify(lines.slice(-80)));
    } catch {}
  }, [lines, storeKey]);
  const [problem, setProblem] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [busy, setBusy] = useState(0);
  const [inCall, setInCall] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState("");
  const [awaiting, setAwaiting] = useState(false); // a message was sent and no answer has come back yet
  const [onScreen, setOnScreen] = useState(0); // page tools running («مدار» working on the screen)

  const linesRef = useRef<ChatLine[]>([]);
  const userTurns = useRef(0); // messages the user sent in this tab (a «yes» is tied to one of them)
  const lastUserText = useRef("");
  const pending = useRef<string | null>(null);
  const endTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const call = useRef(false);
  const waiting = useRef(false); // a user turn was sent and the answer hasn't been spoken yet
  const busyRef = useRef(0);
  const queue = useRef<string[]>([]);
  const playing = useRef(false);
  const gen = useRef(0); // bumped by «قاطع»/end call: any audio still loading for an older turn is dropped
  const currentUrl = useRef<string | null>(null);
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
  const dropAudio = useCallback(() => {
    audio.current?.pause();
    if (currentUrl.current) URL.revokeObjectURL(currentUrl.current);
    currentUrl.current = null;
  }, []);

  const playNext = useCallback(async () => {
    const el = audio.current;
    const mine = gen.current;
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
      const blob = await res.blob();
      if (!call.current || gen.current !== mine) return; // interrupted or call ended while loading
      dropAudio();
      const url = URL.createObjectURL(blob);
      currentUrl.current = url;
      el.src = url;
      el.onended = () => {
        if (gen.current !== mine) return;
        void playNext();
      };
      await el.play();
    } catch {
      if (gen.current === mine) void playNext();
    }
  }, [dropAudio]);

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
    const raw = {
      ...createVoiceTools({
        fetch: (...a) => fetch(...a),
        navigate: (path) => router.push(path),
        onCreated: () => router.refresh(),
        page: () => {
          try {
            return isNeutralPage(location.pathname) ? sessionStorage.getItem(LAST_PAGE_KEY) : location.pathname;
          } catch {
            return null;
          }
        },
      }),
      // «مدار» on screen: opens pages, fills fields and presses buttons where the user can watch.
      ...createUiTools({
        navigate: (path) => router.push(path),
        lastUserMessage: () => (userTurns.current ? { text: lastUserText.current, id: userTurns.current } : null),
      }),
    };
    return Object.fromEntries(
      Object.entries(raw).map(([name, fn]) => [
        name,
        async (p: never) => {
          busyRef.current++;
          setBusy((n) => n + 1);
          if (name.startsWith("ui_")) setOnScreen((n) => n + 1);
          try {
            return await (fn as (p: never) => Promise<string>)(p);
          } finally {
            busyRef.current--;
            setBusy((n) => n - 1);
            if (name.startsWith("ui_")) setOnScreen((n) => n - 1);
          }
        },
      ]),
    ) as typeof raw;
  }, [router]);

  // Development only: lets the browser tests drive the page tools without the agent.
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") (window as unknown as { __madarTools?: unknown }).__madarTools = tools;
  }, [tools]);

  // The answer isn't coming (error, disconnect, couldn't connect): stop «يفكّر…», and in a call go back to listening.
  const giveUpTurn = useCallback(() => {
    setAwaiting(false);
    pending.current = null;
    if (waiting.current) {
      waiting.current = false;
      if (call.current && !playing.current) setTimeout(() => listenRef.current(), 200);
    }
  }, []);

  const conversation = useConversation({
    clientTools: tools,
    onMessage: (m) => {
      const role = m.source === "user" ? "user" : "agent";
      add({ role, text: m.message });
      if (role === "agent") {
        setAwaiting(false);
        speak(m.message);
      }
    },
    onError: () => {
      setProblem("تعذّر الاتصال بمدار. حاول مرة ثانية.");
      giveUpTurn();
    },
    onDisconnect: () => {
      if (endTimer.current) clearTimeout(endTimer.current);
      giveUpTurn();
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
      driver.resume(); // a new instruction: «مدار» may work on the page again after «إيقاف»
      userTurns.current++;
      lastUserText.current = t;
      add({ role: "user", text: t });
      waiting.current = true;
      setAwaiting(true);
      if (conversation.status === "connected") {
        conversation.sendUserMessage(t);
        return;
      }
      pending.current = t;
      void open().then((ok) => {
        if (!ok) giveUpTurn();
      });
    },
    [add, conversation, open, giveUpTurn],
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
    gen.current++;
    call.current = false;
    waiting.current = false;
    queue.current = [];
    playing.current = false;
    const r = rec.current;
    rec.current = null;
    r?.abort();
    dropAudio();
    setInCall(false);
    setSpeaking(false);
    setListening(false);
    setHeard("");
  }, [dropAudio]);

  const interrupt = useCallback(() => {
    gen.current++;
    queue.current = [];
    playing.current = false;
    dropAudio();
    setSpeaking(false);
    waiting.current = false;
    listenRef.current();
  }, [dropAudio]);

  useEffect(
    () => () => {
      if (endTimer.current) clearTimeout(endTimer.current);
      call.current = false;
      rec.current?.abort();
      audio.current?.pause();
      if (currentUrl.current) URL.revokeObjectURL(currentUrl.current);
    },
    [],
  );

  const status =
    starting || conversation.status === "connecting"
      ? "أتصل بمدار…"
      : onScreen > 0
        ? "مدار يشتغل على الصفحة…"
        : busy > 0
        ? "مدار يبحث في المنصة…"
        : inCall && speaking
          ? "مدار يتكلم…"
          : inCall && listening
            ? "أسمعك…"
            : awaiting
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
