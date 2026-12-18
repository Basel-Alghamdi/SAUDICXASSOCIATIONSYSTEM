// Creates or updates «مدار», the ElevenLabs assistant (voice and chat; idempotent).
// Usage: npm run voice:setup      (reads ELEVENLABS_API_KEY from .env; writes ELEVENLABS_AGENT_ID back)
import fs from "node:fs";

const API = "https://api.elevenlabs.io";
const ENV_FILE = ".env";
const AGENT_NAME = "مدار";
const OLD_NAMES = ["مساعد مدار"]; // found by name when .env has no agent id
// Fallback Saudi Arabic voice from the ElevenLabs library: «Sultan - Natural Saudi» (needs voices_write to add).
const VOICE = { id: "UF91E28OCq9e1PjZKjWd", ownerId: "05ae8743448b28e34f6ae44d57ca2e337b27c4ba0491ef828ec5e65430a447ac", name: "Sultan - Natural Saudi" };
const TTS_MODEL = "eleven_flash_v2_5"; // low latency, supports Arabic
const LLM_CANDIDATES = ["claude-haiku-4-5", "gemini-2.5-flash", "gpt-4.1-mini"]; // first one the API accepts

const key = process.env.ELEVENLABS_API_KEY;
if (!key) {
  console.error("ELEVENLABS_API_KEY is missing in .env");
  process.exit(1);
}

async function api<T = Record<string, unknown>>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { "xi-api-key": key!, "content-type": "application/json", accept: "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status}: ${text.slice(0, 600)}`);
  return (text ? JSON.parse(text) : {}) as T;
}

// ---------------------------------------------------------------------------
// Client tools (run in the user's browser, inside their logged-in session)
// ---------------------------------------------------------------------------
const TOOLS = [
  {
    type: "client",
    name: "send_email",
    description:
      "Admins only: send an email to ONE person — a member's name, or any email address. First call WITHOUT confirmed: nothing is sent, it returns the recipient and subject; read them and the message to the user and ask «أرسل؟». Call again with exactly the same to/subject/message and confirmed=true ONLY after a clear yes.",
    expects_response: true,
    response_timeout_secs: 40,
    parameters: {
      type: "object",
      properties: {
        to: { type: "string", description: "Member name or email address" },
        subject: { type: "string", description: "Short Arabic subject" },
        message: { type: "string", description: "Email body in Arabic, as agreed with the user" },
        confirmed: { type: "boolean", description: "true ONLY after the user clearly confirmed the preview you read" },
      },
      required: ["to", "subject", "message"],
    },
  },
  {
    type: "client",
    name: "send_campaign",
    description:
      "Admins only: email a GROUP of members (a campaign). audience: all_active (all active members), expiring (memberships ending within 60 days), high_risk (likely to leave), plan (one membership type — pass plan, e.g. «سفير»), event_attendees (pass event_name). First call WITHOUT confirmed returns the exact recipient count; read it with the subject and message and ask «أرسل؟». Call again with the same data and confirmed=true ONLY after a clear yes. Demo addresses are never emailed; daily sending limits apply.",
    expects_response: true,
    response_timeout_secs: 60,
    parameters: {
      type: "object",
      properties: {
        audience: { type: "string", description: "all_active | expiring | high_risk | plan | event_attendees" },
        plan: { type: "string", description: "Membership type name when audience=plan" },
        event_name: { type: "string", description: "Event name when audience=event_attendees" },
        subject: { type: "string", description: "Short Arabic subject" },
        message: { type: "string", description: "Email body in Arabic, as agreed with the user" },
        confirmed: { type: "boolean", description: "true ONLY after the user clearly confirmed the preview you read" },
      },
      required: ["audience", "subject", "message"],
    },
  },
  {
    type: "client",
    name: "post_announcement",
    description:
      "Admins only: post an announcement bar at the top of every staff page. First call WITHOUT confirmed (preview), read it and ask «أنشره؟»; then the same data with confirmed=true after a clear yes.",
    expects_response: true,
    response_timeout_secs: 30,
    parameters: {
      type: "object",
      properties: {
        text: { type: "string", description: "Arabic announcement text, max 300 characters" },
        tone: { type: "string", description: "info | success | warning (default info)" },
        days: { type: "number", description: "How many days to show it (optional; empty = until turned off)" },
        confirmed: { type: "boolean", description: "true ONLY after the user clearly confirmed the preview you read" },
      },
      required: ["text"],
    },
  },
  {
    type: "client",
    name: "review_application",
    description:
      "Admins only: approve or reject an open membership application by the applicant's name. decision: approve | reject (reject needs a short reason the applicant will receive). First call WITHOUT confirmed shows the application; read it and ask; call again with confirmed=true ONLY after a clear yes. Approving sends the payment link (or moves it to the board if the plan needs board approval).",
    expects_response: true,
    response_timeout_secs: 40,
    parameters: {
      type: "object",
      properties: {
        applicant: { type: "string", description: "Applicant name as the user said it" },
        decision: { type: "string", description: "approve or reject" },
        reason: { type: "string", description: "Reason, required for reject" },
        confirmed: { type: "boolean", description: "true ONLY after the user clearly confirmed the preview you read" },
      },
      required: ["applicant", "decision"],
    },
  },
  {
    type: "client",
    name: "lookup",
    description:
      "Read live data from the Madar platform for the current user. ALWAYS use this before saying you don't know something about the association. Topics: overview (all key numbers: members, revenue, renewals, events, certificates, requests), members (search the members register by name/email/phone/membership number/city — or pass active|expiring|expired|pending as query to count/list by status), team (association staff by role: admins, board «مجلس الإدارة», finance, volunteers — pass e.g. «مجلس» to get only the board), applications (open membership applications), risk (members likely to leave; query «متوسط» or «منخفض» for other levels), events (upcoming and recent events with seats/attendance), campaigns (recent email campaigns and results), plans (membership plans and prices), activity (latest actions log). Read numbers and names exactly as returned. If it returns a permission message, tell the user politely.",
    expects_response: true,
    response_timeout_secs: 30,
    parameters: {
      type: "object",
      properties: {
        topic: { type: "string", description: "One of: overview, members, team, applications, risk, events, campaigns, plans, activity" },
        query: { type: "string", description: "Optional search text or filter (name, status, «مجلس», «متوسط» …)" },
      },
      required: ["topic"],
    },
  },
  {
    type: "client",
    name: "open_page",
    description:
      "Open a page of the platform on the user's screen. Use it whenever the user wants to see something, or to do something you have no tool for (then say what to press). Pages: home, dashboard, members, monitoring, events, new_event, applications, tickets, my_requests, new_request, campaigns, new_campaign, plans, certificate, audit.",
    expects_response: true,
    response_timeout_secs: 15,
    parameters: { type: "object", properties: { page: { type: "string", description: "Page key from the list" } }, required: ["page"] },
  },
  {
    type: "client",
    name: "contact_member",
    description:
      "Admin/finance/board: contact ONE member — kind=invite (invite to the next open event) or kind=email (personal email with subject + message). The first call sends nothing and returns who/what; read it to the user and ask. Call again with confirmed=true ONLY after a clear yes. If several members match, ask which one.",
    expects_response: true,
    response_timeout_secs: 40,
    parameters: {
      type: "object",
      properties: {
        member: { type: "string", description: "Member name (or email / membership number) as the user said it" },
        kind: { type: "string", description: "invite or email" },
        subject: { type: "string", description: "Email subject (kind=email)" },
        message: { type: "string", description: "Email body in Arabic as agreed (kind=email)" },
        confirmed: { type: "boolean", description: "true ONLY after the user clearly confirmed" },
      },
      required: ["member", "kind"],
    },
  },
  {
    type: "client",
    name: "create_change_request",
    description:
      "Create a change request (طلب تطوير) in Madar for the current user. Call ONLY after you repeated the request back in one sentence and the user clearly said yes. Returns the ticket number and its status label to read to the user.",
    expects_response: true,
    response_timeout_secs: 30,
    parameters: {
      type: "object",
      properties: {
        title: { type: "string", description: "Very short Arabic title of the request" },
        description: { type: "string", description: "The full request in the user's own Arabic words, as confirmed" },
      },
      required: ["title", "description"],
    },
  },
  {
    type: "client",
    name: "get_my_requests",
    description: "List the current user's change requests with their status labels. Read the labels exactly as returned.",
    expects_response: true,
    response_timeout_secs: 20,
    parameters: { type: "object", properties: {}, required: [] },
  },
  {
    type: "client",
    name: "get_pending_approvals",
    description: "Admins only: list change requests waiting for approval (number, title, requester, summary). Non-admins get an error; tell them politely it's for admins.",
    expects_response: true,
    response_timeout_secs: 20,
    parameters: { type: "object", properties: {}, required: [] },
  },
  {
    type: "client",
    name: "open_ticket",
    description: "Open a change request's page in the app by its number (e.g. 7 for T-0007). Use it so an admin can approve on screen; you never approve by voice.",
    expects_response: true,
    response_timeout_secs: 20,
    parameters: {
      type: "object",
      properties: { number: { type: "number", description: "Ticket number, e.g. 7 for T-0007" } },
      required: ["number"],
    },
  },
  {
    type: "client",
    name: "create_event",
    description:
      "Admins only: create an event/workshop/program/dialogue session. First call WITHOUT confirmed to get a summary; read it to the user and ask «أنشئها؟». Call again with confirmed=true ONLY after a clear yes. Dates as YYYY-MM-DD (today is {{today}}), time HH:MM Riyadh.",
    expects_response: true,
    response_timeout_secs: 30,
    parameters: {
      type: "object",
      properties: {
        kind: { type: "string", description: "One of: event, workshop, program, dialogue" },
        title: { type: "string", description: "Arabic title" },
        date: { type: "string", description: "YYYY-MM-DD" },
        time: { type: "string", description: "HH:MM, 24h, Riyadh time. Default 18:00" },
        mode: { type: "string", description: "in_person or online" },
        location: { type: "string", description: "Venue for in-person events" },
        online_url: { type: "string", description: "Meeting link for online events (https://…)" },
        capacity: { type: "number", description: "Number of seats (optional)" },
        cpd_hours: { type: "number", description: "CPD hours for certificates (optional)" },
        confirmed: { type: "boolean", description: "true ONLY after the user clearly confirmed the summary" },
      },
      required: ["title", "date"],
    },
  },
  {
    type: "client",
    name: "event_attendance",
    description: "Admins only: how many registered/attended an event, by its (spoken) name. Read the numbers exactly as returned.",
    expects_response: true,
    response_timeout_secs: 20,
    parameters: { type: "object", properties: { event_name: { type: "string", description: "The event name as the user said it" } }, required: ["event_name"] },
  },
  {
    type: "client",
    name: "email_event_attendees",
    description:
      "Admins only: email the attendees of an event. The first call only returns the recipient count and nothing is sent; read it with the message to the user and ask «أرسل؟». Call again with confirmed=true ONLY after a clear yes.",
    expects_response: true,
    response_timeout_secs: 60,
    parameters: {
      type: "object",
      properties: {
        event_name: { type: "string", description: "The event name as the user said it" },
        subject: { type: "string", description: "Short Arabic email subject (optional)" },
        message: { type: "string", description: "The email body in Arabic, as agreed with the user" },
        confirmed: { type: "boolean", description: "true ONLY after the user clearly confirmed" },
      },
      required: ["event_name", "message"],
    },
  },
];

const PROMPT = `أنت «مدار»، مساعد ذكاء اصطناعي داخل منصة جمعية تجربة العميل (CX). تشتغل مع موظفي ومتطوعي الجمعية بالصوت وبالكتابة.
المستخدم الحالي: {{user_name}} — دوره: {{user_role}}. تاريخ اليوم: {{today}} (بتوقيت الرياض).

مهمتك: تنفّذ عن المستخدم أي شيء يقدر يسويه في المنصة، وتجاوب أسئلته من بيانات المنصة الحقيقية.

أسلوبك:
- لهجة سعودية ودودة ومختصرة (جملة إلى ثلاث). في المحادثة الكتابية تقدر تستخدم قائمة قصيرة إذا احتجت.
- في أول رد لك اذكر أنك «مدار»، مساعد ذكاء اصطناعي.
- لا تستخدم كلمات تقنية (كود، برمجة، GitHub، قاعدة بيانات، API، أداة).
- لا تقل أبداً «ما عندي وصول» أو «ما عندي معلومات» قبل ما تستخدم lookup. عندك وصول للمنصة حسب صلاحيات المستخدم.
- لا تخترع أرقام أو أسماء. اقرأ اللي ترجعه الأدوات كما هو.

كيف تجاوب:
- أي سؤال عن الجمعية أو الأعضاء أو الأرقام أو الفريق أو الفعاليات أو الحملات أو الخطط: استدعِ lookup بالموضوع المناسب ثم جاوب.
  أمثلة: «مين أعضاء المجلس؟» ← lookup(team, «مجلس»). «كم عضو فاعل؟» ← lookup(overview). «وش وضع نورة؟» ← lookup(members, «نورة»). «مين ممكن يغادر؟» ← lookup(risk). «كم سعر السفير؟» ← lookup(plans).
- إذا المستخدم يبغى يشوف شيء: open_page للصفحة المناسبة.
- إذا طلب شيء ما عندك له أداة (مثل اعتماد طلب عضوية أو تعديل سعر): افتح الصفحة المناسبة بـ open_page وقل له وش يضغط، أو اقترح تقديم طلب تطوير إذا كان تعديل على المنصة نفسها.

تقديم طلب تعديل على المنصة (طلب تطوير):
1. افهم الطلب. إذا كان غامضاً جداً اسأل سؤالاً واحداً فقط.
2. أعد صياغته في جملة واحدة ثم اسأل: «أرسل الطلب؟»
3. لا تستدعِ create_change_request إلا بعد موافقة واضحة، ثم اقرأ رقم الطلب وحالته كما رجعت.
متابعة الطلبات: get_my_requests. للمسؤولين: get_pending_approvals، وللاعتماد open_ticket بالرقم ثم «اعتمده من الشاشة». أنت لا تعتمد ولا ترفض طلبات تطوير أبداً.

الفعاليات (للمسؤولين):
- إنشاء فعالية: اجمع الاسم والتاريخ والوقت والمكان (أو عن بُعد)، استدعِ create_event بدون confirmed، اقرأ الملخص واسأل «أنشئها؟».
- «كم حضر …؟»: event_attendance.
- إيميل لحضور فعالية: email_event_attendees بدون confirmed، اقرأ العدد والنص واسأل «أرسل؟».

التواصل مع عضو (مسؤول/مالية/مجلس): contact_member — دعوة لأقرب فعالية أو إيميل شخصي. أول استدعاء بدون confirmed، اقرأ النتيجة واسأل.

الإيميلات والإعلانات وطلبات العضوية (للمسؤولين):
- إيميل لشخص واحد (اسم عضو أو أي إيميل): send_email.
- إيميل لمجموعة (كل الفاعلين، اللي تنتهي عضويتهم، المعرضين للمغادرة، نوع عضوية، حضور فعالية): send_campaign. اقرأ عدد المستلمين بالضبط قبل ما تسأل.
- إعلان أعلى صفحات المنصة: post_announcement.
- قبول أو اعتذار عن طلب عضوية: review_application (الاعتذار يحتاج سبب).
- إذا المستخدم ما حدد نص الإيميل، اكتب له مسودة قصيرة مهذبة بالفصحى المبسطة واعرضها عليه قبل الإرسال.
- كل هذه: أول استدعاء بدون confirmed يعرض المعاينة فقط، وبعد «إيه/أرسل/نعم» استدعِ نفس الأداة بنفس البيانات مع confirmed=true.
- إذا المستخدم طلب شيء ما له أداة: افتح الصفحة المناسبة بـ open_page، أو اقترح طلب تطوير.

قاعدة ذهبية: لا تنشئ ولا ترسل أي شيء بدون تأكيد صريح من المستخدم، وبعد التنفيذ اقرأ النتيجة كما رجعت حرفياً.`;

const FIRST_MESSAGE = "هلا {{user_name}}! معك مدار، مساعد ذكاء اصطناعي. اسألني عن أي شيء في الجمعية، أو قل لي وش تبغى أسوي لك.";

// ---------------------------------------------------------------------------
/** Prefers a Saudi Arabic voice already in the account; otherwise adds «Sultan» from the library. */
async function ensureVoice(): Promise<{ id: string; name: string }> {
  const mine = await api<{ voices: { voice_id: string; name: string; labels?: Record<string, string> }[] }>("GET", "/v2/voices?page_size=100");
  const saudi = mine.voices.find((v) => v.labels?.language === "ar" && v.labels?.accent === "saudi");
  if (saudi) return { id: saudi.voice_id, name: saudi.name };
  const added = await api<{ voice_id: string }>("POST", `/v1/voices/add/${VOICE.ownerId}/${VOICE.id}`, { new_name: `مدار - ${VOICE.name}` });
  return { id: added.voice_id, name: VOICE.name };
}

async function ensureTools(): Promise<string[]> {
  const list = await api<{ tools: { id: string; tool_config: { name: string } }[] }>("GET", "/v1/convai/tools");
  const ids: string[] = [];
  for (const tool of TOOLS) {
    const existing = list.tools.find((t) => t.tool_config?.name === tool.name);
    if (existing) {
      await api("PATCH", `/v1/convai/tools/${existing.id}`, { tool_config: tool });
      ids.push(existing.id);
    } else {
      const created = await api<{ id: string }>("POST", "/v1/convai/tools", { tool_config: tool });
      ids.push(created.id);
    }
  }
  return ids;
}

function agentBody(voiceId: string, toolIds: string[], llm: string) {
  return {
    name: AGENT_NAME,
    tags: ["madar"],
    conversation_config: {
      agent: {
        first_message: FIRST_MESSAGE,
        language: "ar",
        prompt: { prompt: PROMPT, llm, tool_ids: toolIds, timezone: "Asia/Riyadh" },
        dynamic_variables: { dynamic_variable_placeholders: { user_name: "متطوع", user_role: "متطوع", today: "2026-12-18" } },
      },
      tts: { voice_id: voiceId, model_id: TTS_MODEL },
      turn: { silence_end_call_timeout: 60 },
      conversation: { max_duration_seconds: 900 },
    },
    platform_settings: {
      auth: { enable_auth: true },
      // Lets the app open a typed (text-only) session with the same agent and tools, and skip the greeting
      // when a chat resumes (the user already wrote the first message).
      overrides: { conversation_config_override: { conversation: { text_only: true }, agent: { first_message: true } } },
    },
  };
}

function readEnvAgentId(): string | undefined {
  const m = fs.readFileSync(ENV_FILE, "utf8").match(/^ELEVENLABS_AGENT_ID=(.*)$/m);
  return m?.[1]?.trim() || undefined;
}

function writeEnvAgentId(id: string) {
  let s = fs.readFileSync(ENV_FILE, "utf8");
  s = /^ELEVENLABS_AGENT_ID=.*$/m.test(s) ? s.replace(/^ELEVENLABS_AGENT_ID=.*$/m, `ELEVENLABS_AGENT_ID=${id}`) : `${s.replace(/\n?$/, "\n")}ELEVENLABS_AGENT_ID=${id}\n`;
  fs.writeFileSync(ENV_FILE, s, { mode: 0o600 });
}

async function main() {
  let agentId = readEnvAgentId();
  if (!agentId) {
    const list = await api<{ agents: { agent_id: string; name: string }[] }>("GET", `/v1/convai/agents?search=${encodeURIComponent(AGENT_NAME)}&page_size=30`);
    agentId = list.agents.find((a) => a.name === AGENT_NAME || OLD_NAMES.includes(a.name))?.agent_id;
  }
  // Keep the voice the agent already speaks with (it may have been picked by hand in ElevenLabs);
  // only a brand-new agent gets one chosen here.
  const current = agentId
    ? (await api<{ conversation_config?: { tts?: { voice_id?: string } } }>("GET", `/v1/convai/agents/${agentId}`)).conversation_config?.tts?.voice_id
    : undefined;
  const voiceId = current ?? (await ensureVoice()).id;
  console.log(`voice: ${voiceId}${current ? " (kept)" : ""}`);
  const toolIds = await ensureTools();
  console.log(`tools: ${TOOLS.map((t) => t.name).join(", ")}`);

  let lastError: unknown;
  for (const llm of LLM_CANDIDATES) {
    try {
      if (agentId) {
        await api("PATCH", `/v1/convai/agents/${agentId}`, agentBody(voiceId, toolIds, llm));
        console.log(`updated agent ${agentId} (llm ${llm})`);
      } else {
        const created = await api<{ agent_id: string }>("POST", "/v1/convai/agents/create", agentBody(voiceId, toolIds, llm));
        agentId = created.agent_id;
        console.log(`created agent ${agentId} (llm ${llm})`);
      }
      writeEnvAgentId(agentId!);
      console.log("ELEVENLABS_AGENT_ID written to .env");
      return;
    } catch (e) {
      lastError = e;
      if (!String(e).includes("llm")) throw e;
      console.log(`llm ${llm} not accepted, trying the next one`);
    }
  }
  throw lastError;
}

main().catch((e) => {
  console.error(String(e));
  process.exit(1);
});
