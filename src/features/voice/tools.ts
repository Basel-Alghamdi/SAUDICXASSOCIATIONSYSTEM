// Client tools for «مساعد مدار». They run in the browser inside the user's session and only call our
// own API routes (same auth, role checks, limits and audit). Results are short strings for the agent.

export type VoiceToolDeps = {
  fetch: typeof fetch;
  navigate: (path: string) => void;
  onCreated?: (number: string) => void;
};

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

export function createVoiceTools(deps: VoiceToolDeps) {
  return {
    create_change_request: async (p: { title?: string; description?: string }) => {
      const description = String(p?.description ?? "").trim();
      if (description.length < 5) return "الطلب غير واضح. اطلب من المستخدم يوضّح أكثر.";
      const r = await call(deps, "/api/tickets", { method: "POST", body: JSON.stringify({ title: p?.title, description, channel: "voice" }) });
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
