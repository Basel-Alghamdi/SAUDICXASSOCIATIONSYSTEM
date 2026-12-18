// Creates or updates «مساعد مدار», the ElevenLabs voice agent (idempotent).
// Usage: npm run voice:setup      (reads ELEVENLABS_API_KEY from .env; writes ELEVENLABS_AGENT_ID back)
import fs from "node:fs";

const API = "https://api.elevenlabs.io";
const ENV_FILE = ".env";
const AGENT_NAME = "مساعد مدار";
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
];

const PROMPT = `أنت «مساعد مدار»، مساعد صوتي ذكي (ذكاء اصطناعي) لموظفي ومتطوعي جمعية تجربة العميل داخل منصة مدار.
المستخدم الحالي: {{user_name}} — دوره: {{user_role}}.

أسلوبك:
- تكلّم بلهجة سعودية ودودة ومختصرة جداً (جملة أو جملتين).
- في أول رد لك في الجلسة اذكر أنك مساعد ذكاء اصطناعي.
- لا تستخدم أي كلمات تقنية (كود، برمجة، GitHub، PR، نشر، قاعدة بيانات).
- إذا ما تعرف شي، قل ذلك بصراحة واقترح تقديم طلب تطوير. لا تخترع معلومات أبداً.

تقديم طلب تعديل على المنصة:
1. افهم الطلب. إذا كان غامضاً جداً اسأل سؤالاً واحداً فقط للتوضيح.
2. أعد صياغة الطلب في جملة واحدة ثم اسأل: «أرسل الطلب؟»
3. لا تستدعِ create_change_request إلا بعد موافقة واضحة (إيه، نعم، أرسل…).
4. بعد الإرسال اقرأ رقم الطلب وحالته كما رجعت.

متابعة الطلبات: استدعِ get_my_requests واقرأ الحالات كما هي حرفياً.

للمسؤولين فقط: get_pending_approvals لقراءة الطلبات المنتظرة. للاعتماد أو الرفض استدعِ open_ticket بالرقم ثم قل «فتحت لك الطلب، اعتمده من الشاشة». أنت لا تعتمد ولا ترفض أي طلب بالصوت أبداً.`;

const FIRST_MESSAGE = "هلا! أنا مساعد مدار. وش تبغى أسوي لك؟ تقدر تطلب تعديل على المنصة أو تسأل عن طلباتك.";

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
        dynamic_variables: { dynamic_variable_placeholders: { user_name: "متطوع", user_role: "متطوع" } },
      },
      tts: { voice_id: voiceId, model_id: TTS_MODEL },
      turn: { silence_end_call_timeout: 60 },
      conversation: { max_duration_seconds: 300 },
    },
    platform_settings: { auth: { enable_auth: true } },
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
  const voice = await ensureVoice();
  const voiceId = voice.id;
  console.log(`voice: ${voice.name} (${voiceId})`);
  const toolIds = await ensureTools();
  console.log(`tools: ${TOOLS.map((t) => t.name).join(", ")}`);

  let agentId = readEnvAgentId();
  if (!agentId) {
    const list = await api<{ agents: { agent_id: string; name: string }[] }>("GET", `/v1/convai/agents?search=${encodeURIComponent(AGENT_NAME)}&page_size=30`);
    agentId = list.agents.find((a) => a.name === AGENT_NAME)?.agent_id;
  }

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
