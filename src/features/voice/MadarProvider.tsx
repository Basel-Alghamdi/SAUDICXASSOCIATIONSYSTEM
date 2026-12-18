"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { ConversationProvider, useConversation } from "@elevenlabs/react";
import { createVoiceTools } from "./tools";
import { createUiTools } from "./driver/tools";
import { createMemberTools } from "@/features/member-madar/tools";
import { driver } from "./driver/store";
import { historyContext, type ChatLine } from "./chat";
import {
  canReuseSession,
  chatsKey,
  currentKey,
  newChatId,
  parseChats,
  readChats,
  removeChat,
  restoreChats,
  saveLines,
  summaries,
  writeChats,
  type Conversation,
  type ConversationSummary,
} from "./history";
import { LAST_PAGE_KEY, isNeutralPage } from "@/lib/pageContext";

/**
 * One «مدار» conversation at a time for the whole app. It lives in the /app layout, so it keeps going when «مدار»
 * opens another page. The agent always runs in text mode; a voice call adds the browser's speech-to-text
 * in front and reads the answers aloud with the Noor voice (/api/voice/tts).
 * Earlier chats are kept on this device (history.ts): start a new one, reopen or delete an old one.
 */
type Madar = {
  enabled: boolean;
  lines: ChatLine[];
  /** Earlier chats, newest first (the open one too, once it has a message). */
  conversations: ConversationSummary[];
  currentId: string;
  newChat: () => void;
  openChat: (id: string) => void;
  deleteChat: (id: string) => void;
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

/**
 * audience: "staff" (default) is the admin app's «مدار». "member" is the public «مدار» for members and visitors: its
 * own agent and endpoints (/api/member/*), public pages only, and chats kept for this tab only (sessionStorage), so a
 * shared computer never shows the next visitor someone's membership details.
 */
type Audience = "staff" | "member";
type Props = { enabled: boolean; userId: string; userName: string; userRole: string; audience?: Audience; children: ReactNode };
const API: Record<Audience, { signedUrl: string; tts: string }> = {
  staff: { signedUrl: "/api/voice/signed-url", tts: "/api/voice/tts" },
  member: { signedUrl: "/api/member/voice/signed-url", tts: "/api/member/voice/tts" },
};
/** Where chats are kept: on this device for staff, in this tab only for members and visitors. */
const chatBox = (audience: Audience): Storage => (audience === "member" ? sessionStorage : localStorage);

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
      conversations: [], currentId: "", newChat: () => {}, openChat: () => {}, deleteChat: () => {},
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

/** The list of stored chats, for useSyncExternalStore: it follows this tab's changes and other tabs' (storage event). */
const NO_CHATS: ConversationSummary[] = [];
function chatsStore(userId: string, audience: Audience = "staff") {
  const subs = new Set<() => void>();
  let raw: string | null = null;
  let list = NO_CHATS;
  return {
    subscribe(onChange: () => void) {
      const onStorage = (e: StorageEvent) => {
        if (e.key === chatsKey(userId)) onChange();
      };
      subs.add(onChange);
      window.addEventListener("storage", onStorage);
      return () => {
        subs.delete(onChange);
        window.removeEventListener("storage", onStorage);
      };
    },
    get() {
      let now: string | null = null;
      try {
        now = chatBox(audience).getItem(chatsKey(userId));
      } catch {}
      if (now !== raw) {
        raw = now;
        list = summaries(parseChats(now));
      }
      return list;
    },
    server: () => NO_CHATS,
    changed: () => subs.forEach((f) => f()),
  };
}

function Live({ userId, userName, userRole, audience = "staff", children }: Props) {
  const router = useRouter();
  const [lines, setLines] = useState<ChatLine[]>([]);
  // The chats are kept on this device, per user (a shared laptop never shows the previous person's chats). The open
  // chat belongs to this browser tab: a reload keeps it; a new tab starts a new chat, with the old ones in the list.
  const [currentId, setCurrentId] = useState(newChatId);
  const currentRef = useRef(currentId);
  const chats = useMemo(() => chatsStore(userId, audience), [userId, audience]);
  const conversations = useSyncExternalStore(chats.subscribe, chats.get, chats.server);
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    try {
      const { list, currentId: open } = restoreChats(chatBox(audience), sessionStorage, userId, Date.now());
      chats.changed();
      const chat = list.find((c) => c.id === open);
      if (chat) {
        currentRef.current = chat.id;
        linesRef.current = chat.lines;
        setCurrentId(currentRef.current);
        setLines(linesRef.current);
      }
    } catch {}
  }, [userId, chats, audience]);
  /** Read the stored chats, change them, save (other tabs may have changed them since). */
  const commit = useCallback(
    (change: (list: Conversation[]) => Conversation[]) => {
      try {
        const before = readChats(chatBox(audience), userId);
        const after = change(before);
        if (after === before) return;
        writeChats(chatBox(audience), userId, after);
        chats.changed();
      } catch {}
    },
    [userId, chats, audience],
  );
  useEffect(() => {
    if (!restored.current) return;
    commit((list) => saveLines(list, currentId, lines, Date.now()));
    try {
      sessionStorage.setItem(currentKey(userId), currentId);
    } catch {}
  }, [lines, currentId, userId, commit]);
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
  const sessionFor = useRef<string | null>(null); // the chat the agent's session was started for (null: none, or it was left)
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
      const res = await fetch(API[audience].tts, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) });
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
  }, [dropAudio, audience]);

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
    const lastUserMessage = () => (userTurns.current ? { text: lastUserText.current, id: userTurns.current } : null);
    // Members and visitors: their own tools (public info, email code, their membership) and public pages only.
    const raw = audience === "member"
      ? createMemberTools({ fetch: (...a) => fetch(...a), navigate: (path) => router.push(path), lastUserMessage })
      : {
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
        lastUserMessage,
      }),
    };
    return Object.fromEntries(
      Object.entries(raw).map(([name, fn]) => [
        name,
        async (p: never) => {
          busyRef.current++;
          setBusy((n) => n + 1);
          if (name.startsWith("ui_") || name === "m_open") setOnScreen((n) => n + 1);
          try {
            return await (fn as (p: never) => Promise<string>)(p);
          } finally {
            busyRef.current--;
            setBusy((n) => n - 1);
            if (name.startsWith("ui_") || name === "m_open") setOnScreen((n) => n - 1);
          }
        },
      ]),
    ) as typeof raw;
  }, [router, audience]);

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

  // A session that belongs to a chat the user has left (new chat, another chat) is ignored while it closes.
  const mine = () => sessionFor.current === currentRef.current;
  const conversation = useConversation({
    clientTools: tools,
    onMessage: (m) => {
      if (!mine()) return;
      const role = m.source === "user" ? "user" : "agent";
      add({ role, text: m.message });
      if (role === "agent") {
        setAwaiting(false);
        speak(m.message);
      }
    },
    onError: () => {
      if (!mine()) return;
      setProblem("تعذّر الاتصال بمدار. حاول مرة ثانية.");
      giveUpTurn();
    },
    onDisconnect: () => {
      if (!mine()) return;
      if (endTimer.current) clearTimeout(endTimer.current);
      giveUpTurn();
    },
  });
  const connected = conversation.status === "connected";

  const open = useCallback(async () => {
    const chat = currentRef.current;
    setProblem(null);
    setStarting(true);
    try {
      const res = await fetch(API[audience].signedUrl, { cache: "no-store" });
      const body = (await res.json().catch(() => ({}))) as { signedUrl?: string };
      if (!res.ok || !body.signedUrl) throw new Error("no signed url");
      if (currentRef.current !== chat) return true; // the user left this chat while connecting
      sessionFor.current = chat;
      conversation.startSession({
        signedUrl: body.signedUrl,
        connectionType: "websocket",
        textOnly: true,
        overrides: { agent: { firstMessage: "" }, conversation: { textOnly: true } },
        dynamicVariables: audience === "member" ? { today: riyadhToday() } : { user_name: userName, user_role: userRole, today: riyadhToday() },
      });
      if (endTimer.current) clearTimeout(endTimer.current);
      endTimer.current = setTimeout(() => conversation.endSession(), MAX_SESSION_MS);
      return true;
    } catch {
      if (currentRef.current !== chat) return true;
      setProblem("تعذّر الاتصال بمدار. حاول مرة ثانية.");
      return false;
    } finally {
      setStarting(false);
    }
  }, [conversation, userName, userRole, audience]);

  // The message that opened a session is sent once connected, with the earlier chat as context.
  useEffect(() => {
    if (!connected || !pending.current || !canReuseSession(connected, sessionFor.current, currentRef.current)) return;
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
      if (canReuseSession(conversation.status === "connected", sessionFor.current, currentRef.current)) {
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
    if (!canReuseSession(conversation.status === "connected", sessionFor.current, currentRef.current)) void open();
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

  // ---------- chats: new, reopen, delete ----------
  // Leaving the open chat stops what still runs for it (call, page actions, the answer it waits for) and ends the
  // agent's session: the agent remembers everything said in it. The next message starts a new session that gets only
  // the open chat's own earlier lines (none for a new chat), the same way a chat resumes after a reload.
  const switchTo = useCallback(
    (id: string, chatLines: ChatLine[]) => {
      sessionFor.current = null;
      pending.current = null;
      if (endTimer.current) clearTimeout(endTimer.current);
      conversation.endSession();
      endCall();
      driver.stop();
      setAwaiting(false);
      setProblem(null);
      lastUserText.current = "";
      currentRef.current = id;
      linesRef.current = chatLines;
      setCurrentId(id);
      setLines(chatLines);
    },
    [conversation, endCall],
  );
  const newChat = useCallback(() => switchTo(newChatId(), []), [switchTo]);
  const openChat = useCallback(
    (id: string) => {
      if (id === currentRef.current) return;
      let chat: Conversation | undefined;
      try {
        chat = readChats(chatBox(audience), userId).find((c) => c.id === id);
      } catch {}
      if (chat) switchTo(chat.id, chat.lines);
    },
    [switchTo, userId, audience],
  );
  const deleteChat = useCallback(
    (id: string) => {
      commit((list) => removeChat(list, id));
      if (id === currentRef.current) newChat();
    },
    [commit, newChat],
  );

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
    conversations,
    currentId,
    newChat,
    openChat,
    deleteChat,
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
