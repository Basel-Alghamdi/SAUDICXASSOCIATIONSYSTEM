// Members' «مدار»: the agent's own tools, run in the visitor's browser against the public /api/member endpoints.
// The page tools (ui_read/ui_fill/ui_click and m_open) come from the shared driver, limited to public pages.
import { createUiTools } from "@/features/voice/driver/tools";
import { MEMBER_PAGES, canonicalPath, memberPathOf } from "./pages";

export type MemberToolDeps = {
  fetch: typeof fetch;
  navigate: (path: string) => void;
  lastUserMessage?: () => { text: string; id: number } | null;
};

async function json(res: Response): Promise<{ ok: boolean; status: number; body: Record<string, unknown> }> {
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { ok: res.ok, status: res.status, body };
}

export function createMemberTools(deps: MemberToolDeps) {
  // The challenge of the last code sent (only in this tab's memory; the code itself never is).
  let challenge: string | null = null;

  const ui = createUiTools({
    navigate: deps.navigate,
    lastUserMessage: deps.lastUserMessage,
    resolvePath: (page) => {
      const p = memberPathOf(page);
      return p ? canonicalPath(p) : null;
    },
    pagesHint: `${Object.keys(MEMBER_PAGES).join(", ")}، أو /join/apply/<CODE> أو /events/<slug>`,
  });

  return {
    m_open: ui.ui_open,
    ui_read: ui.ui_read,
    ui_fill: ui.ui_fill,
    ui_click: ui.ui_click,

    m_info: async (p: { topic?: string }) => {
      const topic = p?.topic === "events" ? "events" : "plans";
      const r = await json(await deps.fetch(`/api/member/info?topic=${topic}`, { cache: "no-store" }));
      return r.ok ? String(r.body.text ?? "") : String(r.body.error ?? "تعذّر جلب المعلومات الآن.");
    },

    m_verify_start: async (p: { email?: string }) => {
      const r = await json(
        await deps.fetch("/api/member/verify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "start", email: p?.email ?? "" }) }),
      );
      if (!r.ok) return String(r.body.error ?? "تعذّر إرسال الرمز الآن.");
      challenge = String(r.body.challenge ?? "");
      if (r.body.demoCode)
        return `حساب تجريبي: بريده ما يستقبل رسائل. اكتب للمستخدم في ردك الآن بالضبط: «هذا حساب تجريبي، ورمز التحقق التجريبي هو ${r.body.demoCode}»، واطلب منه يكتبه هنا.`;
      return `${r.body.message} اطلب منه الرمز.`;
    },

    m_verify_code: async (p: { code?: string }) => {
      if (!challenge) return "ما أرسلت رمز بعد. اطلب البريد واستدعِ m_verify_start أول.";
      const r = await json(
        await deps.fetch("/api/member/verify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "confirm", code: p?.code ?? "", challenge }) }),
      );
      if (!r.ok) return String(r.body.error ?? "تعذّر التحقق الآن.");
      challenge = null;
      return `تم التحقق${r.body.name ? ` (${r.body.name})` : ""}. استدعِ m_my_membership.`;
    },

    m_my_membership: async () => {
      const r = await json(await deps.fetch("/api/member/me", { cache: "no-store" }));
      if (r.status === 401) return "ما تحققنا من هويته بعد (أو انتهت الجلسة بعد 30 دقيقة). اطلب بريده واستدعِ m_verify_start.";
      return r.ok ? String(r.body.text ?? "") : String(r.body.error ?? "تعذّر جلب بيانات العضوية الآن.");
    },
  };
}
