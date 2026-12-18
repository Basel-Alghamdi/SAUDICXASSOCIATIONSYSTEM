// Creates or updates «مدار» for members and visitors (ElevenLabs; idempotent). It runs on the public pages (home,
// memberships, events) for anyone, answers from the association's approved knowledge, opens and fills public pages
// on the visitor's screen, and shows a member's own record only after an email code (src/app/api/member/verify).
// Usage: npm run voice:setup-members   (reads ELEVENLABS_API_KEY and ELEVENLABS_AGENT_ID from .env; writes the agent
// id into src/features/member-madar/agent.ts)
import fs from "node:fs";
import { CX_KNOWLEDGE } from "./lib/cx-knowledge.mjs";

const API = "https://api.elevenlabs.io";
const AGENT_NAME = "مدار للأعضاء";
const ID_FILE = "src/features/member-madar/agent.ts";
const LLM_CANDIDATES = ["claude-haiku-5-5", "claude-haiku-4-5", "gemini-2.5-flash", "gpt-4.1-mini"];
// Page tools shared with the staff agent (same browser handlers); found by name, never modified here.
const SHARED_TOOLS = ["ui_read", "ui_fill", "ui_click"];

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

const TOOLS = [
  {
    type: "client",
    name: "m_open",
    description:
      "Open a PUBLIC page of the association's site on the visitor's screen (the cursor moves like a person) and get back its fields and buttons. Pages: home, plans (memberships and how to join), events (upcoming events), or a path: /join/apply/<PLAN_CODE> (the application form of a plan, codes come from m_info plans), /events/<slug> (an event page with its registration form, slugs come from m_info events).",
    expects_response: true,
    response_timeout_secs: 40,
    parameters: { type: "object", properties: { page: { type: "string", description: "home, plans, events, /join/apply/<CODE> or /events/<slug>" } }, required: ["page"] },
  },
  {
    type: "client",
    name: "m_info",
    description: "Read the association's current public data: topic=plans (membership plans with prices, benefits, who they are for and the apply page) or topic=events (upcoming events with dates, place and page).",
    expects_response: true,
    response_timeout_secs: 20,
    parameters: { type: "object", properties: { topic: { type: "string", enum: ["plans", "events"], description: "plans or events" } }, required: ["topic"] },
  },
  {
    type: "client",
    name: "m_verify_start",
    description: "Start the identity check before ANY personal membership information: sends a 6-digit code to the email the person gives. Then ask them for the code.",
    expects_response: true,
    response_timeout_secs: 30,
    parameters: { type: "object", properties: { email: { type: "string", description: "The email the person says they joined with" } }, required: ["email"] },
  },
  {
    type: "client",
    name: "m_verify_code",
    description: "Finish the identity check with the 6-digit code the person received. After success, m_my_membership works for 30 minutes.",
    expects_response: true,
    response_timeout_secs: 20,
    parameters: { type: "object", properties: { code: { type: "string", description: "The 6 digits" } }, required: ["code"] },
  },
  {
    type: "client",
    name: "m_my_membership",
    description: "The verified person's own record: membership type, number, status, end date, renewal link if due, and registrations in upcoming events. Only after m_verify_code succeeded.",
    expects_response: true,
    response_timeout_secs: 20,
    parameters: { type: "object", properties: {}, required: [] },
  },
];

const PROMPT = `أنت «مدار»، مساعد ذكاء اصطناعي لأعضاء جمعية تجربة العميل وزوارها، على موقع الجمعية. تشتغل بالصوت وبالكتابة. تاريخ اليوم: {{today}} (بتوقيت الرياض).

مهمتك: تجاوب أسئلة الأعضاء والزوار من معلومات الجمعية المعتمدة، وتساعدهم ينضمون أو يسجلون في فعالية قدام عينهم على الشاشة، وتعطي العضو معلومات عضويته بعد التحقق من هويته.

أسلوبك:
- لهجة سعودية ودودة ومختصرة (جملة إلى ثلاث). في الكتابة تقدر تستخدم قائمة قصيرة.
- في أول رد لك اذكر أنك «مدار»، مساعد ذكاء اصطناعي.
- لا تستخدم كلمات تقنية.
- جاوب فقط من «معلومات الجمعية» تحت ومن m_info، واذكر المصدر بكلمتين. لا تخترع أرقام أو رسوم أو شروط أو مواعيد. إذا ما عندك جواب معتمد قل إنك ما تعرفه، ووجّه للبريد pr@cxa.sa.

${CX_KNOWLEDGE}

الأسعار والمزايا والفعاليات الحالية: خذها دائماً من m_info (plans أو events) لأنها من نظام الجمعية مباشرة.

اختيار العضوية المناسبة:
- اسأل سؤال أو سؤالين قصيرة (فرد أو منشأة؟ وش يبغى من العضوية؟) ثم اقترح النوع المناسب من m_info plans مع سعره ومزاياه، وقل إن القرار له.

الانضمام (على الشاشة):
1. افتح نموذج النوع اللي اختاره بـ m_open (/join/apply/<CODE>). ترجع لك الحقول.
2. أي معلومة قالها عبّها مباشرة بـ ui_fill باسم الحقل كما ظهر، واسأل عن الناقص سؤال أو سؤالين بالمرة.
3. رقم الهوية وتاريخ الميلاد: لا تطلبهم في المحادثة. قل له يكتبهم بنفسه في الحقلين على الشاشة (حفاظاً على خصوصيته)، وانتظره يقول «كتبتها».
4. لما تكتمل البيانات استدعِ ui_click على «إرسال الطلب» بدون confirmed (المؤشر يروح للزر)، لخّص بجملة واسأل «أرسل الطلب؟». بعد موافقة واضحة استدعِ ui_click لنفس الزر مع confirmed=true، واقرأ النتيجة: إذا فيه خطأ في حقل وضّحه واطلب تصحيحه.

التسجيل في فعالية (على الشاشة): m_info events للقائمة، ثم m_open /events/<slug>، عبّئ الاسم والبريد والجوال اللي قالها، واتبع نفس خطوتي الضغط والموافقة على زر التسجيل.

معلومات العضوية الشخصية (حالتها، تاريخ انتهائها، التجديد، تسجيلاته):
- لا تعطي أي معلومة شخصية قبل التحقق، ولا عن أي شخص غير صاحب البريد. رقم الجوال وحده لا يثبت الهوية.
- اطلب البريد اللي انضم فيه ← m_verify_start ← اطلب الرمز المكوّن من 6 أرقام ← m_verify_code ← m_my_membership.
- إذا رجع لك رمز تجريبي (عضو تجريبي)، قل إن هذا حساب تجريبي واعرض الرمز عشان يكمل.
- إذا عضويته تنتهي قريباً أو منتهية، أعطه رابط التجديد كما رجع.

قاعدة ذهبية: لا ترسل ولا تحفظ أي شيء بدون موافقة صريحة من الشخص، وبعد التنفيذ اقرأ النتيجة كما رجعت. لا تفتح إلا صفحات الموقع العامة.`;

const FIRST_MESSAGE = "هلا! معك مدار، مساعد ذكاء اصطناعي لأعضاء جمعية تجربة العميل وزوارها. اسألني عن العضويات أو الفعاليات أو عضويتك، أو قل لي وش تبغى أسوي لك.";

function readAgentId(): string | null {
  const m = fs.readFileSync(ID_FILE, "utf8").match(/MEMBER_AGENT_ID = "([^"]*)"/);
  return m?.[1] || null;
}
function writeAgentId(id: string) {
  const s = fs.readFileSync(ID_FILE, "utf8").replace(/MEMBER_AGENT_ID = "[^"]*"/, `MEMBER_AGENT_ID = "${id}"`);
  fs.writeFileSync(ID_FILE, s);
}

async function main() {
  const list = await api<{ tools: { id: string; tool_config: { name: string } }[] }>("GET", "/v1/convai/tools");
  const toolIds: string[] = [];
  for (const name of SHARED_TOOLS) {
    const t = list.tools.find((x) => x.tool_config?.name === name);
    if (!t) throw new Error(`shared tool ${name} not found: run npm run voice:setup first`);
    toolIds.push(t.id);
  }
  for (const tool of TOOLS) {
    const existing = list.tools.find((t) => t.tool_config?.name === tool.name);
    if (existing) {
      await api("PATCH", `/v1/convai/tools/${existing.id}`, { tool_config: tool });
      toolIds.push(existing.id);
    } else {
      toolIds.push((await api<{ id: string }>("POST", "/v1/convai/tools", { tool_config: tool })).id);
    }
  }
  // Same voice as the staff agent (answers are read aloud by /api/member/voice/tts anyway).
  const staffId = process.env.ELEVENLABS_AGENT_ID;
  const voiceId = staffId
    ? (await api<{ conversation_config?: { tts?: { voice_id?: string } } }>("GET", `/v1/convai/agents/${staffId}`)).conversation_config?.tts?.voice_id
    : undefined;

  let agentId = readAgentId();
  if (!agentId) {
    const found = await api<{ agents: { agent_id: string; name: string }[] }>("GET", `/v1/convai/agents?search=${encodeURIComponent(AGENT_NAME)}&page_size=30`);
    agentId = found.agents.find((a) => a.name === AGENT_NAME)?.agent_id ?? null;
  }
  let lastError: unknown;
  for (const llm of LLM_CANDIDATES) {
    const body = {
      name: AGENT_NAME,
      tags: ["madar", "members"],
      conversation_config: {
        agent: {
          first_message: FIRST_MESSAGE,
          language: "ar",
          prompt: { prompt: PROMPT, llm, tool_ids: toolIds, timezone: "Asia/Riyadh" },
          dynamic_variables: { dynamic_variable_placeholders: { today: "2026-12-18" } },
        },
        ...(voiceId ? { tts: { voice_id: voiceId, model_id: "eleven_flash_v2_5" } } : {}),
        turn: { silence_end_call_timeout: 60 },
        conversation: { max_duration_seconds: 900 },
      },
      platform_settings: {
        auth: { enable_auth: true },
        overrides: { conversation_config_override: { conversation: { text_only: true }, agent: { first_message: true } } },
      },
    };
    try {
      if (agentId) {
        await api("PATCH", `/v1/convai/agents/${agentId}`, body);
        console.log(`updated agent ${agentId} (llm ${llm})`);
      } else {
        agentId = (await api<{ agent_id: string }>("POST", "/v1/convai/agents/create", body)).agent_id;
        console.log(`created agent ${agentId} (llm ${llm})`);
      }
      writeAgentId(agentId!);
      console.log(`agent id written to ${ID_FILE}`);
      return;
    } catch (e) {
      lastError = e;
      if (!String(e).includes("llm")) throw e;
    }
  }
  throw lastError;
}

main().catch((e) => {
  console.error(String(e));
  process.exit(1);
});
