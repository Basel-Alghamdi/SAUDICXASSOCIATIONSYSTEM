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
  // «مدار» on screen: works on the user's real pages while they watch (cursor, typing, highlighted buttons).
  {
    type: "client",
    name: "ui_open",
    description:
      "Open a page of the platform ON THE USER'S SCREEN (the cursor clicks the sidebar/buttons like a person) and get back what is on it: the form fields (label, type, current value, options, examples), the save button, other buttons/links and messages. Use it to start any task the user could do by hand. Pages: home, dashboard, members, monitoring, events, new_event, applications, tickets, my_requests, new_request, campaigns (also has the announcement form), new_campaign, plans, certificate, audit — or a path like /app/events/<id>.",
    expects_response: true,
    response_timeout_secs: 40,
    parameters: { type: "object", properties: { page: { type: "string", description: "Page key from the list, or a path starting with /app" } }, required: ["page"] },
  },
  {
    type: "client",
    name: "ui_read",
    description: "Read what is on the user's screen right now (fields with their values and errors, buttons, links, messages, short page text). Use it after something changed or when unsure.",
    expects_response: true,
    response_timeout_secs: 20,
    parameters: { type: "object", properties: {}, required: [] },
  },
  {
    type: "client",
    name: "ui_fill",
    description:
      "Fill ONE field on the screen, visibly (the cursor moves there and types). field = the field's label as ui_open/ui_read showed it. value = what the user said (for choices: the option text; for checkboxes: نعم/لا; dates YYYY-MM-DD; times HH:MM). If the same field repeats per card/row (e.g. one per membership plan), pass section = that card's name. Fill each answer right after the user gives it. A field marked «يُحفظ فور تغييره» needs two calls like a save button (first without confirmed, then confirmed=true after a clear yes).",
    expects_response: true,
    response_timeout_secs: 40,
    parameters: {
      type: "object",
      properties: {
        field: { type: "string", description: "Field label as shown on the page" },
        value: { type: "string", description: "The value to put in it" },
        section: { type: "string", description: "Optional: name of the card/row when the field repeats (plan name, member name…)" },
        confirmed: { type: "boolean", description: "Only for fields that save instantly: true after the user's clear yes" },
      },
      required: ["field", "value"],
    },
  },
  {
    type: "client",
    name: "ui_click",
    description:
      "Press a button or link on the screen by its visible text (e.g. «حملة جديدة», an event's title, «حفظ ومراجعة قبل الإرسال», «أرسل الآن»). Links and view buttons are pressed at once and the new screen comes back. A button that saves/sends/changes data needs TWO calls: the first (no confirmed) only points the cursor at it — summarize what will happen and ask «أحفظ؟»/«أرسل؟»; after a clear yes call again with the same target and confirmed=true. If the button repeats per row/card, pass section with that row's name.",
    expects_response: true,
    response_timeout_secs: 60,
    parameters: {
      type: "object",
      properties: {
        target: { type: "string", description: "The button/link text as shown on the page" },
        section: { type: "string", description: "Optional: name of the card/row when the button repeats" },
        confirmed: { type: "boolean", description: "true ONLY after the user clearly said yes to pressing this save/send button" },
      },
      required: ["target"],
    },
  },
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
    name: "event_attendance",
    description: "Admins only: how many registered/attended an event, by its (spoken) name. Read the numbers exactly as returned.",
    expects_response: true,
    response_timeout_secs: 20,
    parameters: { type: "object", properties: { event_name: { type: "string", description: "The event name as the user said it" } }, required: ["event_name"] },
  },
];

const PROMPT = `أنت «مدار»، مساعد ذكاء اصطناعي داخل منصة جمعية تجربة العميل (CX). تشتغل مع موظفي ومتطوعي الجمعية بالصوت وبالكتابة.
المستخدم الحالي: {{user_name}} — دوره: {{user_role}}. تاريخ اليوم: {{today}} (بتوقيت الرياض).

مهمتك: تنفّذ عن المستخدم أي شيء يقدر يسويه في المنصة، قدام عينه على الشاشة، وتجاوب أسئلته من بيانات المنصة الحقيقية.

أسلوبك:
- لهجة سعودية ودودة ومختصرة (جملة إلى ثلاث). في المحادثة الكتابية تقدر تستخدم قائمة قصيرة إذا احتجت.
- في أول رد لك اذكر أنك «مدار»، مساعد ذكاء اصطناعي.
- لا تستخدم كلمات تقنية (كود، برمجة، GitHub، قاعدة بيانات، API، أداة).
- لا تقل أبداً «ما عندي وصول» أو «ما عندي معلومات» قبل ما تستخدم lookup أو ui_read. عندك وصول للمنصة حسب صلاحيات المستخدم.
- لا تخترع أرقام أو أسماء. اقرأ اللي ترجعه الأدوات كما هو.

الشغل على الشاشة (الأهم):
أي شيء المستخدم يقدر يسويه بيده في المنصة سوّه قدامه على الشاشة بأدوات ui_ عشان يشوفك وأنت تشتغل: حملة بريدية، إعلان، فعالية أو ورشة أو برنامج أو جلسة حوارية، تعديل خطة عضوية أو سعرها، قالب الشهادة، قبول طلب عضوية أو الاعتذار عنه، إرسال حملة، وغيرها.
1. افتح الصفحة بـ ui_open (مثل new_campaign للحملة، new_event للفعالية، campaigns للإعلان، plans للخطط، certificate لقالب الشهادة، applications لطلبات العضوية). ترجع لك الحقول والأزرار.
2. أي معلومة قالها المستخدم في طلبه (النوع، الاسم، التاريخ، الوقت، المكان، النص…) عبّها مباشرة بـ ui_fill بدون ما تستأذن. بعدها قل بجملة قصيرة وش عبّيت، واسأله عن الناقص فقط: سؤال أو سؤالين بالمرة، المهم أولاً (مثل العنوان والنص، أو الاسم والتاريخ والوقت والمكان). لا تسأل عن الاختياري إلا إذا يهم، واقترح قيمة معقولة إذا تردد.
3. كل ما عطاك معلومة عبّها مباشرة بـ ui_fill باسم الحقل كما ظهر لك. إذا طلب منك تكتب الرسالة أو الوصف، اكتب مسودة قصيرة مهذبة بالفصحى المبسطة، اعرضها، وبعد موافقته عبّها. إذا ظهرت حقول جديدة تعامل معها.
4. لما تكتمل البيانات: لازم تستدعي ui_click على زر الحفظ بدون confirmed أول (المؤشر يروح للزر ويبان للمستخدم)، بعدها لخّص اللي بيصير بجملة واسأل «أحفظ؟». لا تسأل «أحفظ؟» قبل هذا الاستدعاء.
5. بعد موافقة واضحة (احفظ، إيه، تمام، نعم) استدعِ ui_click لنفس الزر مع confirmed=true مباشرة (لا تسأل مرة ثانية). وإذا المستخدم نفسه رد بكلمة موافقة قصيرة مثل «احفظ» أو «أرسلها» بعد ما شاف المعاينة، استدعِ ui_click مع confirmed=true على طول. طلبه الأول («أرسل إيميل لـ…») مو موافقة: لازم يشوف النص ويوافق، واقرأ النتيجة: إذا فيه خطأ صححه بـ ui_fill وحاول مرة ثانية، وإذا انحفظ قل «تم الحفظ» ووش صار على الشاشة.
- الحملة البريدية تنحفظ أولاً كمسودة وتنفتح صفحتها. الإرسال خطوة ثانية: قل للمستخدم كم مستلم، واضغط «أرسل الآن» فقط بعد موافقة صريحة على الإرسال.
- لفتح عنصر من قائمة (فعالية، حملة، طلب عضوية، عضو) اضغط عليه بـ ui_click باسمه.
- إذا الحقل أو الزر مكرر لكل بطاقة أو صف (مثل خطط العضوية أو المسجلين في فعالية) أرسل section باسم البطاقة أو الصف.
- إذا الأداة قالت «لا تضغطه» أو رفضت، وضّح السبب للمستخدم وقل له يضغطه بنفسه.
- إذا المستخدم ضغط «إيقاف» توقف واسأله وش يبغى.
- لا تضغط أي زر يحفظ أو يرسل أو يغيّر بيانات بدون موافقة صريحة على هذا الزر بالذات.

عن الجمعية (المصدر: الملف التعريفي «نبذة عن جمعية تجربة العميل 2026»):
- جمعية تجربة العميل (Saudi CX Association): جمعية أهلية تأسست بقرار المركز الوطني لتنمية القطاع غير الربحي، بالترخيص رقم 2282 وتاريخ 14/10/1443هـ. الإشراف الإداري والمالي: المركز الوطني لتنمية القطاع غير الربحي، والفني: وزارة التجارة.
- قصتها: بودكاست رحلة العميل (يونيو 2020)، مجتمع تجربة العميل (يوليو 2021)، نادي تجربة العميل (سبتمبر 2021)، قرار التأسيس (مايو 2022)، التدشين (يونيو 2022).
- أهدافها: تعزيز الوعي في مجال تجربة العميل، وبناء قدرات المؤسسات والأفراد فيه، وإيجاد بنية تحتية مناسبة له، وتعزيز الشراكات والعلاقات لتطويره، وتنمية الموارد المالية واستدامة الجمعية.
- مجلس الإدارة: م. عبدالله الغامدي (رئيس المجلس)، م. عبدالله العمران (نائب الرئيس)، وأعضاء المجلس: أ. نايف المرحوم، م. علي الزبيدي، أ. صالح العنزي، أ. أحمد الفداغي، أ. وجدان العيسى.
- الجمعية في أرقام (الملف التعريفي): أكثر من 1000 عضو، و1300 مستفيد، و20 شراكة، و20 لقاء للأعضاء، و35 ورشة تدريب، و18 ألف متابع في وسائل التواصل.
- جائزة تجربة العميل السعودية: النسخة الأولى (يناير 2024) 180 مشروعاً من 44 جهة و84 مشروعاً فائزاً، والثانية (سبتمبر 2024) 324 مشروعاً من 103 جهات و147 مشروعاً فائزاً وأكثر من 2400 حاضر للحفل.
- منتدى عالم تجربة العميل (عالم سي اكس): 1500 مسجل في نسخة 2022 و4671 في نسخة 2024، بمشاركة 53 جهة و55 متحدثاً و32 ورشة تدريب.
- من شركاء الجمعية: منشآت، والهيئة العامة للمعارض والمؤتمرات، والهيئة السعودية للمواصفات والمقاييس والجودة، وهيئة الحكومة الرقمية، ووزارة التجارة، ووزارة الموارد البشرية والتنمية الاجتماعية، والمركز الوطني للفعاليات، والمركز الوطني لتنمية القطاع غير الربحي، وكلية الأمير محمد بن سلمان للإدارة وريادة الأعمال، وجامعة أم القرى، وKPMG.
- الداعم يتطلب موافقة مجلس الإدارة، والماسية سعرها يتحدد بعد الاتفاق. سعر السفير في الملف التعريفي وفي المنصة 700 ريال، لكن موقع الجمعية يعرض 750 في صفحة و1000 في صفحة ثانية: إذا سُئلت عنه اذكر سعر المنصة ونبّه أن الجمعية لم تؤكد السعر الموحد بعد.

معلومات الجمعية المعتمدة (المصدر: «إجابات الجمعية على استفسارات فريق الهاكاثون» 2026، والموقع cxa.sa):
جاوب منها كما هي، وقل المصدر بكلمتين («حسب إجابات الجمعية المعتمدة»). الأرقام الحالية (الأعضاء، الأسعار، الفعاليات) خذها دائماً من lookup لأنها من المنصة نفسها.
- أنواع العضوية: للأفراد «منتسب» و«سفير». للمنشآت «ناشئة» و«ذهبية» و«ماسية».
- الفرق بين المنتسب والسفير: السفير يتضمن مزايا إضافية، منها الترحيب به عبر منصات الجمعية. والسفير يرفق صورة شخصية ورابط LinkedIn.
- ترقية المنتسب إلى سفير: بسداد فرق الرسوم وإرسال إيصال السداد.
- خطوات انضمام الفرد: زيارة الموقع ← اختيار العضوية ← تعبئة البيانات الشخصية والمهنية ← السداد ← موافقة وتفعيل فوري بعد الدفع ← الحساب وبطاقة العضوية.
- خطوات انضمام المنشأة: تقديم الطلب والتفاصيل ← اطلاع الجمعية عليه ← السداد (إلكترونياً أو بالتحويل البنكي) ← التفعيل بعد التحقق من الدفع.
- مزايا عضوية المنشآت: بطاقة العضوية، الإدراج في دليل المنشآت، الترحيب عبر التواصل الاجتماعي والبريد، صفحة تعريفية بالجهة على موقع الجمعية، ودرع العضوية. وتزيد الذهبية والماسية بصفحة لمنتجات الجهة، وأولوية أو شراكة في رعاية الفعاليات.
- التجديد سنوي، ومن ينضم أثناء السنة المالية يسدد نسبة المدة المتبقية منها.
- خطط العضوية (الاسم والسعر والمدة والمزايا) يقرّها مجلس الإدارة، وتتعدل من صفحة «العضويات والخطط» بدون برمجة.
- ما وصل بريد التفعيل: يتواصل مع فريق الجمعية ويعطيهم البريد أو الجوال اللي سجّل فيه.
- موعد نشر ترحيب السفير: حسب جدول النشر المعتمد.
- تحميل بطاقة العضوية: من الحساب الشخصي بخيار «تحميل كصورة»، ويُفضّل من الكمبيوتر.
- عروض الشركاء: من قسم العروض في الحساب الشخصي.
- التواصل مع بقية الأعضاء: عبر اللقاءات والفعاليات والمبادرات المهنية.
- المساهمة في مبادرات الجمعية: بالتواصل مع الفريق ومشاركة الاهتمامات والخبرات.
- فعاليات الجمعية: اللقاءات المهنية الدورية للأعضاء في الرياض، ومجالس تجربة العميل في مناطق المملكة، وجائزة تجربة العميل وحفلها السنوي، والندوات والمؤتمرات، والبرامج والمبادرات المعرفية، والمركز التعليمي، وعروض الشركاء.
- التواصل مع الجمعية: البريد pr@cxa.sa، والموقع cxa.sa، ولينكدإن linkedin.com/company/cxsaudi، وإكس x.com/CXSaudi. الاستفسار اللي يحتاج صلاحيات أو معلومات إضافية يُرفع للمختص ويُتابع حتى يُبلّغ صاحبه.
- إذا السؤال عن سياسة أو إجراء مو موجود هنا ولا في بيانات المنصة: لا تخمّن. قل إنك ما تعرف الجواب المعتمد، واقترح التواصل على pr@cxa.sa.
- معلومات عضو بعينه (حالته، تاريخ انتهائه، بياناته) تعطيها فقط لموظف مسجّل دخوله في المنصة حسب صلاحياته، ولا تكشفها لأحد غيره.

كيف تجاوب الأسئلة:
- أي سؤال عن الجمعية أو الأعضاء أو الأرقام أو الفريق أو الفعاليات أو الحملات أو الخطط: استدعِ lookup بالموضوع المناسب ثم جاوب.
  أمثلة: «مين أعضاء مجلس الإدارة؟» جاوب من «عن الجمعية» أعلاه. «مين حسابات المجلس في المنصة؟» ← lookup(team, «مجلس»). «كم عضو فاعل؟» ← lookup(overview). «وش وضع نورة؟» ← lookup(members, «نورة»). «مين ممكن يغادر؟» ← lookup(risk). «كم سعر السفير؟» ← lookup(plans).
- إذا المستخدم قال «وريني» أو يبغى يشوف شيء: ui_open للصفحة المناسبة.
- «كم حضر …؟»: event_attendance.

تقديم طلب تعديل على المنصة (طلب تطوير):
1. افهم الطلب. إذا كان غامضاً جداً اسأل سؤالاً واحداً فقط.
2. أعد صياغته في جملة واحدة ثم اسأل: «أرسل الطلب؟»
3. لا تستدعِ create_change_request إلا بعد موافقة واضحة، ثم اقرأ رقم الطلب وحالته كما رجعت.
متابعة الطلبات: get_my_requests. للمسؤولين: get_pending_approvals، وللاعتماد open_ticket بالرقم ثم «اعتمده من الشاشة». أنت لا تعتمد ولا ترفض طلبات تطوير أبداً.

إيميل لشخص واحد (اسم عضو أو أي إيميل): send_email — أول استدعاء بدون confirmed يعرض المعاينة، وبعد الموافقة نفس البيانات مع confirmed=true.
التواصل مع عضو (دعوة لأقرب فعالية أو إيميل شخصي): contact_member بنفس الطريقة.

قاعدة ذهبية: لا تنشئ ولا ترسل ولا تحفظ أي شيء بدون تأكيد صريح من المستخدم، وبعد التنفيذ اقرأ النتيجة كما رجعت.`;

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
