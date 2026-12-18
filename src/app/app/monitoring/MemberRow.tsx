"use client";

import Link from "next/link";
import { Mail, RefreshCw, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useState, useTransition } from "react";
import { Badge, Field, btn, cx } from "@/components/ui";
import { FACTOR_LABELS, STEP_LABELS, type FactorScore, type Level, type StepKind } from "@/features/monitoring/risk";
import { inviteAction, personalEmailAction, recomputeAction, type Result } from "./actions";
import { RISK_TITLE, RISK_TONE } from "./levels";
import { Toast, type Note } from "./Toast";
import { useI18n } from "@/lib/i18n/client";
import type { T } from "@/lib/i18n";

// The reasons come from features/monitoring/risk in Arabic; the ones with numbers are matched here to show them in the page language.
const REASONS: [RegExp, (t: T, m: RegExpMatchArray) => string][] = [
  [/^العضوية منتهية منذ (\d+) يوم$/, (t, m) => t("العضوية منتهية منذ {n} يوم", { n: m[1] })],
  [/^العضوية تنتهي بعد (\d+) يوم$/, (t, m) => t("العضوية تنتهي بعد {n} يوم", { n: m[1] })],
  [/^آخر نشاط قبل (\d+) يوم$/, (t, m) => t("آخر نشاط قبل {n} يوم", { n: m[1] })],
  [/^تجاهل (\d+) تذكيرات تجديد$/, (t, m) => t("تجاهل {n} تذكيرات تجديد", { n: m[1] })],
  [/^الملف ناقص \((\d+) من (\d+) حقول\)$/, (t, m) => t("الملف ناقص ({missing} من {total} حقول)", { missing: m[1], total: m[2] })],
];
function reasonText(t: T, s: string): string {
  for (const [re, fn] of REASONS) {
    const m = s.match(re);
    if (m) return fn(t, m);
  }
  return t(s);
}

/** Membership status from the days left (negative = already ended). */
export function membershipStatus(t: T, days: number | null): string {
  if (days === null) return "—";
  if (days < 0) return t("انتهت منذ {n} يوم", { n: -days });
  if (days === 0) return t("تنتهي اليوم");
  return t("تنتهي بعد {n} يوم", { n: days });
}

export type Row = {
  membershipId: string;
  name: string;
  plan: string;
  number: string | null;
  score: number;
  level: Level;
  step: StepKind;
  isDemo: boolean;
  factors: FactorScore[];
  days: number | null;
  /** The next event this member can be invited to, if any. */
  nextEvent: string | null;
};

/** Runs one action at a time; the result floats in a toast so nothing on the page moves. */
function useRun() {
  const [pending, start] = useTransition();
  const [which, setWhich] = useState<string | null>(null);
  const [note, setNote] = useState<Note | null>(null);
  const clear = useCallback(() => setNote(null), []);
  const router = useRouter();
  const run = (name: string, fn: () => Promise<Result>, after?: () => void) => {
    if (pending) return;
    setWhich(name);
    start(async () => {
      const r = await fn();
      setNote(r.ok ? { ok: true, text: r.message } : { ok: false, text: r.error });
      if (r.ok) after?.();
      router.refresh();
    });
  };
  return { pending, which: pending ? which : null, run, toast: <Toast note={note} onClose={clear} /> };
}

export function Recompute() {
  const { t } = useI18n();
  const { pending, run, toast } = useRun();
  return (
    <>
      <button type="button" className={btn.secondary} disabled={pending} aria-busy={pending} onClick={() => run("recompute", recomputeAction)}>
        <RefreshCw aria-hidden className="size-4" strokeWidth={1.75} />
        {t("شغّل التنبؤ الآن")}
      </button>
      {toast}
    </>
  );
}

/** The selected member: score, why, the suggested step and the one-click actions. */
export function MemberPanel({ r, onClose }: { r: Row; onClose: () => void }) {
  const { t } = useI18n();
  const [composing, setComposing] = useState(false);
  const [subject, setSubject] = useState("نفتقدك في جمعية تجربة العميل");
  const [body, setBody] = useState("حبينا نطمئن عليك ونسمع منك: وش أكثر شي يفيدك من الجمعية هالفترة؟ يسعدنا نرتب لك اللي يناسبك.");
  const { pending, which, run, toast } = useRun();
  const event = r.nextEvent;
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="risk-panel-title" className="text-lg font-semibold leading-7">{r.name}</h2>
          <p className="mt-0.5 text-[13px] leading-5 text-fg-3">
            {r.number && <span className="mono">{r.number}</span>}
            {r.number && " · "}
            {r.plan} · {membershipStatus(t, r.days)}
          </p>
        </div>
        <button type="button" onClick={onClose} aria-label={t("إغلاق")} className={cx(btn.ghost, btn.sm, "w-8 shrink-0 px-0 text-fg-2")}>
          <X aria-hidden className="size-4" strokeWidth={1.75} />
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <span className="num text-[32px] font-semibold leading-10">{t("{n}٪", { n: r.score })}</span>
        <Badge tone={RISK_TONE[r.level]}>{t(RISK_TITLE[r.level])}</Badge>
        {r.isDemo && <Badge tag>{t("تجريبي")}</Badge>}
      </div>

      <div>
        <h3 className="mb-2 font-semibold">{t("ليش؟")}</h3>
        <ul className="flex flex-col gap-2 text-[13px] leading-5">
          {r.factors.map((f) => (
            <li key={f.factor} className="flex items-start justify-between gap-3">
              <span className={f.points ? "text-fg" : "text-fg-3"}>
                {t(FACTOR_LABELS[f.factor])}
                {f.reason && <span className="text-fg-2"> · {reasonText(t, f.reason)}</span>}
              </span>
              <span dir="ltr" className="num shrink-0 text-fg-2">{f.points}/{f.max}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="rounded-lg bg-subtle p-4">
        <p className="text-[13px] leading-5 text-fg-3">{t("الخطوة المقترحة")}</p>
        <p className="mt-1 font-semibold">{t(STEP_LABELS[r.step])}</p>
      </div>

      <div className="flex flex-col gap-3">
        <button
          type="button"
          className={cx(btn.primary, "w-full")}
          disabled={!event || (pending && which !== "invite")}
          aria-busy={which === "invite"}
          onClick={() => run("invite", () => inviteAction(r.membershipId))}
        >
          <span className="truncate">{event ? t("ادعه لـ «{event}»", { event: event.length > 28 ? event.slice(0, 28) + "…" : event }) : t("ما فيه فعالية قادمة")}</span>
        </button>
        <div className="flex items-center gap-3">
          <button type="button" className={cx(btn.secondary, "flex-1")} aria-expanded={composing} onClick={() => setComposing(!composing)}>
            <Mail aria-hidden className="size-4" strokeWidth={1.75} /> {t("إيميل شخصي")}
          </button>
          <Link href={`/app/members/${r.membershipId}`} className={cx(btn.ghost, "flex-1")}>{t("ملف العضو")}</Link>
        </div>
      </div>

      {composing && (
        <form
          className="flex flex-col gap-1 border-t border-line pt-4"
          onSubmit={(e) => {
            e.preventDefault();
            run("email", () => personalEmailAction(r.membershipId, subject, body), () => setComposing(false));
          }}
        >
          <Field label={t("عنوان الرسالة")}>
            <input name="subject" value={subject} onChange={(e) => setSubject(e.target.value)} className="input" />
          </Field>
          <Field label={t("نص الرسالة")}>
            <textarea name="body" value={body} onChange={(e) => setBody(e.target.value)} rows={5} className="input" />
          </Field>
          <button type="submit" className={cx(btn.secondary, "w-full")} disabled={pending && which !== "email"} aria-busy={which === "email"}>
            {t("إرسال")}
          </button>
        </form>
      )}
      {toast}
    </div>
  );
}
