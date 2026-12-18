// Client tools for «مدار» (the assistant). They run in the browser inside the user's session and only call our
// own API routes (same auth, role checks, limits and audit). Results are short strings for the agent.

export type VoiceToolDeps = {
  fetch: typeof fetch;
  navigate: (path: string) => void;
  onCreated?: (number: string) => void;
  /** The page the user is looking at (or last looked at), so a change request says which page it is about. */
  page?: () => string | null;
};

import { PAGES, isPageKey, isTopic } from "./lookup";

type Json = Record<string, unknown>;

async function call(deps: VoiceToolDeps, path: string, init?: RequestInit): Promise<{ ok: boolean; status: number; body: Json | Json[] }> {
  try {
    const res = await deps.fetch(path, { ...init, headers: { "content-type": "application/json", ...(init?.headers ?? {}) }, credentials: "same-origin" });
    const body = (await res.json().catch(() => ({}))) as Json | Json[];
    return { ok: res.ok, status: res.status, body };
  } catch {
    return { ok: false, status: 0, body: {} };
  }
}

const errorText = (body: Json | Json[], fallback: string) => (!Array.isArray(body) && typeof body.error === "string" && /[\u0600-\u06FF]/.test(body.error) ? body.error : fallback);

const KIND_AR: Record<string, string> = { program: "برنامج", event: "فعالية", workshop: "ورشة عمل", dialogue: "جلسة حوارية" };

type EventMatch = { id: string; title: string; kind: string; date: string; past: boolean; registered: number; accepted: number; attended: number; rate: number | null };

export function createVoiceTools(deps: VoiceToolDeps) {
  // Audience sizes the user was told, per event: the send must use the same number (the server re-checks it).
  const previewed = new Map<string, number>();

  async function findEvent(name: string): Promise<{ list: EventMatch[] } | { error: string }> {
    const r = await call(deps, `/api/agent/events?q=${encodeURIComponent(name)}`);
    if (r.status === 403) return { error: "هذه الأداة للمسؤولين فقط." };
    if (!r.ok || !Array.isArray(r.body)) return { error: "تعذّر البحث عن الفعالية الآن." };
    return { list: r.body as unknown as EventMatch[] };
  }

  // Member the user was told about before a confirmed outreach (name → membership id).
  const outreach = new Map<string, string>();
  // Admin actions the user has seen a preview of (key → recipient count for campaigns, 0 otherwise).
  const seen = new Map<string, number>();

  /** Preview first; run only when confirmed AND this exact action was previewed in this conversation. */
  async function act(action: string, payload: Json, confirmed: unknown, ask: string): Promise<string> {
    const key = `${action}:${JSON.stringify(payload)}`;
    const run = confirmed === true && seen.has(key);
    const count = seen.get(key);
    if (run) seen.delete(key); // one preview allows exactly one run: a retry or a timeout needs a fresh preview
    const r = await call(deps, "/api/agent/act", {
      method: "POST",
      body: JSON.stringify({ action, ...payload, confirmed: run, ...(run ? { confirm_count: count } : {}) }),
    });
    if (!r.ok) return errorText(r.body, "تعذّر التنفيذ الآن.");
    const b = r.body as Json;
    if (b.preview) {
      seen.set(key, Number(b.count ?? 0));
      return `لم يُنفَّذ شيء بعد. ${b.summary} اقرأ هذا على المستخدم واسأله «${ask}» ولا تستدعِ الأداة نفسها بنفس البيانات مع confirmed=true إلا بعد موافقة واضحة.`;
    }
    return `تم. ${b.result}`;
  }

  return {
    lookup: async (p: { topic?: string; query?: string }) => {
      const topic = String(p?.topic ?? "");
      if (!isTopic(topic)) return "موضوع غير معروف. المواضيع: overview, members, team, applications, risk, events, campaigns, plans, activity.";
      const r = await call(deps, `/api/agent/lookup?topic=${topic}&q=${encodeURIComponent(String(p?.query ?? ""))}`);
      if (!r.ok) return errorText(r.body, "تعذّر جلب المعلومات الآن.");
      return String((r.body as Json).text ?? "");
    },

    open_page: async (p: { page?: string }) => {
      if (!isPageKey(p?.page)) return `صفحة غير معروفة. المتاح: ${Object.keys(PAGES).join(", ")}.`;
      const [path, name] = PAGES[p.page];
      deps.navigate(path);
      return `فتحت صفحة «${name}».`;
    },

    contact_member: async (p: { member?: string; kind?: string; subject?: string; message?: string; confirmed?: boolean }) => {
      const member = String(p?.member ?? "").trim();
      if (!member) return "اسأل المستخدم عن اسم العضو.";
      const kind = p?.kind === "email" ? "email" : "invite";
      const known = outreach.get(`${kind}:${member}`);
      const confirmed = p?.confirmed === true && !!known;
      const r = await call(deps, "/api/agent/outreach", {
        method: "POST",
        body: JSON.stringify({ member, membership_id: known, kind, subject: p?.subject, message: p?.message, confirmed }),
      });
      if (!r.ok) return errorText(r.body, "تعذّر التواصل الآن.");
      const b = r.body as Json;
      if (Array.isArray(b.choices)) {
        return `فيه أكثر من عضو بهذا الاسم: ${(b.choices as Json[]).map((c) => `${c.name} (${c.plan})`).join("، ")}. اسأل المستخدم أي واحد، ثم استدعِ الأداة بالاسم الكامل.`;
      }
      if (b.preview) {
        outreach.set(`${kind}:${member}`, String(b.membership_id));
        const demo = b.demo ? " (عنوان تجريبي، ما بيوصله إيميل فعلي)" : "";
        return kind === "invite"
          ? `لم يُرسل شيء بعد. بأرسل لـ ${b.name}${demo} دعوة لـ «${b.event}». اسأل المستخدم «أرسل الدعوة؟» ولا تستدعِ الأداة مع confirmed=true إلا بعد موافقة واضحة.`
          : `لم يُرسل شيء بعد. بأرسل لـ ${b.name}${demo} إيميل بعنوان «${p?.subject}». اقرأ النص على المستخدم واسأله «أرسل؟» ولا تستدعِ الأداة مع confirmed=true إلا بعد موافقة واضحة.`;
      }
      outreach.delete(`${kind}:${member}`);
      return `تم. ${b.result}`;
    },

    send_email: async (p: { to?: string; subject?: string; message?: string; confirmed?: boolean }) => {
      if (!String(p?.to ?? "").trim()) return "اسأل المستخدم: لمين الإيميل؟ (اسم عضو أو إيميل)";
      if (String(p?.message ?? "").trim().length < 5) return "اتفق مع المستخدم على نص الإيميل.";
      return act("email", { to: p.to, subject: p.subject, message: p.message }, p.confirmed, "أرسل؟");
    },

    send_campaign: async (p: { audience?: string; plan?: string; event_name?: string; subject?: string; message?: string; confirmed?: boolean }) => {
      if (String(p?.message ?? "").trim().length < 5) return "اتفق مع المستخدم على عنوان ونص الإيميل.";
      return act("campaign", { audience: p.audience, plan: p.plan, event_name: p.event_name, subject: p.subject, message: p.message }, p.confirmed, "أرسل؟");
    },

    post_announcement: async (p: { text?: string; tone?: string; days?: number; confirmed?: boolean }) => {
      if (String(p?.text ?? "").trim().length < 3) return "اسأل المستخدم عن نص الإعلان.";
      return act("announcement", { text: p.text, tone: p.tone, days: p.days }, p.confirmed, "أنشره؟");
    },

    review_application: async (p: { applicant?: string; decision?: string; reason?: string; confirmed?: boolean }) => {
      if (!String(p?.applicant ?? "").trim()) return "اسأل المستخدم عن اسم صاحب الطلب.";
      const decision = p.decision === "reject" ? "reject" : "approve";
      return act("application", { applicant: p.applicant, decision, reason: p.reason }, p.confirmed, decision === "approve" ? "أقبله؟" : "أعتذر عنه؟");
    },

    create_event: async (p: Record<string, unknown>) => {
      const title = String(p?.title ?? "").trim();
      const date = String(p?.date ?? "").trim();
      if (title.length < 3 || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return "ناقص: اسم الفعالية وتاريخها (YYYY-MM-DD). اسأل المستخدم عنها.";
      const mode = p?.mode === "online" ? "online" : "in_person";
      const summary = `${KIND_AR[String(p?.kind)] ?? "فعالية"} «${title}» بتاريخ ${date} الساعة ${p?.time ?? "18:00"}، ${mode === "online" ? "عن بُعد" : `في ${p?.location ?? "(المكان؟)"}`}${p?.capacity ? `، ${p.capacity} مقعد` : ""}${p?.cpd_hours ? `، ${p.cpd_hours} ساعة تطوير مهني` : ""}.`;
      if (p?.confirmed !== true) {
        return `لم يُنشأ شيء بعد. اقرأ هذا الملخص على المستخدم واسأله «أنشئها؟»: ${summary} لا تستدعِ create_event مع confirmed=true إلا بعد موافقة واضحة.`;
      }
      const r = await call(deps, "/api/agent/events", { method: "POST", body: JSON.stringify({ ...p, mode, confirmed: true }) });
      if (!r.ok) return `تعذّر إنشاء الفعالية: ${errorText(r.body, "تأكد من البيانات وحاول مرة ثانية.")}`;
      const b = r.body as Json;
      deps.navigate(`/app/events/${b.id}`);
      return `تم إنشاء «${b.title}» (${b.date}) والتسجيل مفتوح. فتحتها على الشاشة؛ رابط التسجيل فيها جاهز للمشاركة.`;
    },

    event_attendance: async (p: { event_name?: string }) => {
      const name = String(p?.event_name ?? "").trim();
      if (!name) return "اسأل المستخدم عن اسم الفعالية.";
      const found = await findEvent(name);
      if ("error" in found) return found.error;
      if (!found.list.length) return "ما لقيت فعالية بهذا الاسم. اسأل المستخدم عن اسم أوضح.";
      return found.list
        .map((e) =>
          e.past
            ? `«${e.title}» (${e.date}): حضر ${e.attended} من ${e.accepted} مقبول، نسبة الحضور ${e.rate ?? 0}٪.`
            : `«${e.title}» (${e.date}) لسا ما صارت: ${e.accepted} مقبول من ${e.registered} مسجل.`,
        )
        .join("\n");
    },

    email_event_attendees: async (p: { event_name?: string; subject?: string; message?: string; confirmed?: boolean }) => {
      const name = String(p?.event_name ?? "").trim();
      const message = String(p?.message ?? "").trim();
      if (!name) return "اسأل المستخدم عن اسم الفعالية.";
      if (message.length < 5) return "اسأل المستخدم وش يبغى يقول في الإيميل.";
      const found = await findEvent(name);
      if ("error" in found) return found.error;
      const ev = found.list.find((e) => e.past) ?? found.list[0];
      if (!ev) return "ما لقيت فعالية بهذا الاسم.";
      if (p?.confirmed !== true || !previewed.has(ev.id)) {
        const r = await call(deps, `/api/agent/events/${ev.id}/email`, { method: "POST", body: JSON.stringify({}) });
        if (!r.ok) return errorText(r.body, "تعذّر حساب المستلمين.");
        const b = r.body as Json;
        previewed.set(ev.id, Number(b.total));
        if (!Number(b.total)) return `ما فيه حضور مسجّل في «${ev.title}»، فما فيه أحد نرسل له.`;
        return `لم يُرسل شيء بعد. الإيميل بيروح لحضور «${ev.title}»: ${b.total} شخص${Number(b.demo) ? ` (منهم ${b.demo} عناوين تجريبية لا يُرسل لها)` : ""}. نص الرسالة: «${message}». اسأل المستخدم «أرسل؟» ولا تستدعِ email_event_attendees مع confirmed=true إلا بعد موافقة واضحة.`;
      }
      const r = await call(deps, `/api/agent/events/${ev.id}/email`, { method: "POST", body: JSON.stringify({ subject: p?.subject, message, confirm_count: previewed.get(ev.id) }) });
      previewed.delete(ev.id);
      if (!r.ok) return `ما انرسل: ${errorText(r.body, "حاول مرة ثانية.")}`;
      return `تم. ${(r.body as Json).result}`;
    },

    create_change_request: async (p: { title?: string; description?: string }) => {
      const description = String(p?.description ?? "").trim();
      if (description.length < 5) return "الطلب غير واضح. اطلب من المستخدم يوضّح أكثر.";
      const r = await call(deps, "/api/tickets", { method: "POST", body: JSON.stringify({ title: p?.title, description, channel: "voice", page: deps.page?.() ?? undefined }) });
      if (!r.ok) return `تعذّر إرسال الطلب: ${errorText(r.body, "حاول مرة ثانية أو استخدم نموذج «طلب جديد».")}`;
      const b = r.body as Json;
      deps.onCreated?.(String(b.number));
      return `تم إرسال الطلب برقم ${b.number}. حالته: ${b.label}.`;
    },

    get_my_requests: async () => {
      const r = await call(deps, "/api/tickets/mine");
      if (!r.ok || !Array.isArray(r.body)) return "تعذّر جلب الطلبات الآن.";
      if (r.body.length === 0) return "ما عنده طلبات حالياً.";
      return r.body.map((t) => `${t.number}: ${t.title} — ${t.label}`).join("\n");
    },

    get_pending_approvals: async () => {
      const r = await call(deps, "/api/tickets/pending");
      if (r.status === 403) return "هذه القائمة للمسؤولين فقط.";
      if (!r.ok || !Array.isArray(r.body)) return "تعذّر جلب الطلبات المنتظرة الآن.";
      if (r.body.length === 0) return "ما فيه طلبات تنتظر الاعتماد.";
      return r.body.map((t, i) => `${i + 1}) ${t.number}: ${t.title} — من ${t.requester}. ${t.summary}`).join("\n");
    },

    open_ticket: async (p: { number?: number | string }) => {
      const n = Number(String(p?.number ?? "").replace(/\D/g, ""));
      if (!n) return "حدد رقم الطلب.";
      const r = await call(deps, `/api/tickets/by-number/${n}`);
      if (!r.ok) return "ما لقيت هذا الطلب.";
      deps.navigate(`/app/tickets/${(r.body as Json).id}`);
      return "فتحت الطلب على الشاشة.";
    },
  };
}
