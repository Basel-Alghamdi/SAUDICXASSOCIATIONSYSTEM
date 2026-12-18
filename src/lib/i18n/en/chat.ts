/**
 * English for the «مدار» chat (home page and the floating panel). Key = the exact Arabic string passed to t().
 * Only the interface is translated: what Madar says (its replies and its spoken voice) stays Arabic.
 */
export const chat: Record<string, string> = {
  // Home chat
  "أهلاً {name}، معك مدار": "Hi {name}, Madar here",
  "اسألني عن أي شيء في الجمعية، أو قل لي وش تبغى أسوي لك. تقدر تكتب، أو تملي بصوتك، أو تكلمني مكالمة.":
    "Ask me anything about the association, or tell me what you'd like done. You can type, dictate, or call me.",
  "«مدار» غير مفعّل حالياً (وضع تجريبي). استخدم الصفحات من القائمة، أو": "Madar isn't enabled right now (demo mode). Use the pages in the menu, or",
  "اكتب طلب تطوير": "write a change request",

  // Suggested questions (suggestionsFor in src/features/voice/chat.ts)
  "وش طلباتي؟": "What are my requests?",
  "أبغى أطلب تعديل على المنصة": "I'd like to request a change to the platform",
  "وش الفعاليات القادمة؟": "What events are coming up?",
  "مين أعضاء مجلس الإدارة؟": "Who's on the board?",
  "وش وضع الجمعية اليوم؟": "How is the association doing today?",
  "مين الأعضاء المعرضين للمغادرة؟": "Which members are at risk of leaving?",
  "وش الطلبات اللي تنتظر اعتمادي؟": "Which requests are waiting for my approval?",
  "أرسل إيميل لكل الأعضاء الفاعلين": "Email all active members",
  "أنشئ ورشة عمل جديدة": "Create a new workshop",
  "كم الإيرادات هذه السنة؟": "What's the revenue this year?",

  // Status (MadarProvider)
  "أتصل بمدار…": "Connecting to Madar…",
  "مدار يبحث في المنصة…": "Madar is searching the platform…",
  "مدار يتكلم…": "Madar is speaking…",
  "أسمعك…": "Listening…",
  "مدار يفكّر…": "Madar is thinking…",
  "مدار يشتغل على الصفحة…": "Madar is working on the page…",

  // «مدار» on screen (driver/Overlay)
  "مدار يشتغل على الصفحة": "Madar is working on this page",
  "إيقاف|stop": "Stop",
  "يفتح الصفحة": "Opening the page",
  "يقرأ الصفحة": "Reading the page",
  "يكتب: {x}": "Typing: {x}",
  "يضغط: {x}": "Pressing: {x}",
  "ينتظر موافقتك: {x}": "Waiting for your OK: {x}",

  // Problems (MadarProvider)
  "تعذّر الاتصال بمدار. حاول مرة ثانية.": "Couldn't connect to Madar. Please try again.",
  "نحتاج إذن المايكروفون للمكالمة. فعّله من إعدادات المتصفح.": "The call needs microphone access. Allow it in your browser settings.",
  "المكالمة الصوتية تحتاج متصفح Chrome أو Safari. تقدر تكتب لمدار هنا.": "Voice calls need Chrome or Safari. You can type to Madar here.",
  "حسناً": "OK",

  // Composer and call
  "مكالمة مع مدار": "Call with Madar",
  "قاطع": "Interrupt",
  "إنهاء": "End call",
  "أسمعك… تكلّم": "Listening… go ahead",
  "اكتب لمدار… مثلاً: مين أعضاء المجلس؟": "Message Madar… e.g. Who's on the board?",
  "اكتب لمدار…": "Message Madar…",
  "رسالتك لمدار": "Your message to Madar",
  "إيقاف الإملاء": "Stop dictation",
  "إملاء صوتي": "Voice dictation",
  "مكالمة صوتية مع مدار": "Voice call with Madar",
  "مكالمة صوتية": "Voice call",
  "إرسال": "Send",

  // Floating panel (VoiceAssistant)
  "مدار (وضع تجريبي) — طلب جديد": "Madar (demo mode) — new request",
  "افتح مدار": "Open Madar",
  "فتح المحادثة كاملة": "Open full chat",
  "إغلاق": "Close",
  "اسأل مدار عن أي شيء، أو اطلب منه يسوي لك شيء.": "Ask Madar anything, or ask it to do something for you.",
};
