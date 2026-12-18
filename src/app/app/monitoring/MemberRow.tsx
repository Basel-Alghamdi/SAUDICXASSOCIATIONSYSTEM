"use client";

import Link from "next/link";
import { Mail } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { btn, cx } from "@/components/ui";
import { FACTOR_LABELS, LEVELS, STEP_LABELS, type FactorScore, type Level, type StepKind } from "@/features/monitoring/risk";
import { inviteAction, personalEmailAction, recomputeAction, type Result } from "./actions";

const BADGE: Record<Level, string> = { high: "bg-rose-100 text-rose-700 ring-1 ring-inset ring-rose-200", medium: "bg-amber-100 text-amber-800 ring-1 ring-inset ring-amber-200", low: "bg-emerald-100 text-emerald-800 ring-1 ring-inset ring-emerald-200" };
const BAR: Record<Level, string> = { high: "bg-coral-400", medium: "bg-cream-200", low: "bg-mint-300" };

type Row = { membershipId: string; name: string; plan: string; number: string | null; score: number; level: Level; reasons: string[]; step: StepKind; isDemo: boolean; factors: FactorScore[] };

function useRun() {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const router = useRouter();
  const run = (fn: () => Promise<Result>, after?: () => void) =>
    start(async () => {
      const r = await fn();
      setMsg(r.ok ? { ok: true, text: r.message } : { ok: false, text: r.error });
      if (r.ok) after?.();
      router.refresh();
    });
  const note = msg && <p role="status" className={cx("mt-3 rounded-2xl p-3 text-sm", msg.ok ? "bg-emerald-50 text-emerald-900" : "bg-rose-50 text-rose-800")}>{msg.text}</p>;
  return { pending, run, note };
}

export function Recompute() {
  const { pending, run, note } = useRun();
  return (
    <div>
      <button className={btn.secondary} disabled={pending} onClick={() => run(recomputeAction)}>{pending ? "جاري الحساب…" : "↻ شغّل التنبؤ الآن"}</button>
      {note}
    </div>
  );
}

export function MemberRow({ r, nextEvent }: { r: Row; nextEvent: string | null }) {
  const [open, setOpen] = useState(false);
  const [composing, setComposing] = useState(false);
  const [subject, setSubject] = useState("نفتقدك في جمعية تجربة العميل");
  const [body, setBody] = useState("حبينا نطمئن عليك ونسمع منك: وش أكثر شي يفيدك من الجمعية هالفترة؟ يسعدنا نرتب لك اللي يناسبك.");
  const { pending, run, note } = useRun();
  return (
    <li className="min-w-0 rounded-3xl border border-night-700 bg-night-900/90 p-4">
      <button className="flex w-full items-center gap-3 text-start" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="min-w-0 flex-1">
          <span className="block font-black">{r.name} {r.isDemo && <span className="text-xs font-normal text-violet-300">· تجريبي</span>}</span>
          <span className="block text-sm text-mist">{r.plan}{r.number ? ` · ${r.number}` : ""}</span>
          {r.reasons[0] && <span className="mt-1 block text-sm">{r.reasons[0]}</span>}
        </span>
        <span className="text-center">
          <span className="block font-latin text-2xl font-black">{r.score}%</span>
          <span className={cx("rounded-full px-2 py-0.5 text-xs font-black", BADGE[r.level])}>{LEVELS[r.level].label}</span>
        </span>
      </button>
      <div className="mt-3 h-2 rounded-full bg-night-700"><div className={cx("h-2 rounded-full", BAR[r.level])} style={{ width: `${r.score}%` }} /></div>
      {open && (
        <div className="mt-4 space-y-4">
          <div>
            <p className="font-black text-violet-300">ليش؟</p>
            <ul className="mt-2 space-y-1.5 text-sm">
              {r.factors.map((f) => (
                <li key={f.factor} className="flex items-center justify-between gap-3">
                  <span className={f.points ? "" : "text-slate-500"}>{FACTOR_LABELS[f.factor]}{f.reason ? `: ${f.reason}` : ""}</span>
                  <span className="font-latin tabular-nums text-mist">{f.points}/{f.max}</span>
                </li>
              ))}
            </ul>
          </div>
          <p className="rounded-2xl bg-night-950 p-3"><span className="font-black text-cyan-300">الخطوة المقترحة: </span>{STEP_LABELS[r.step]}</p>
          <div className="flex flex-wrap gap-2">
            <button className={btn.primary} disabled={pending || !nextEvent} onClick={() => run(() => inviteAction(r.membershipId))}>
              {nextEvent ? `ادعه لـ «${nextEvent.length > 28 ? nextEvent.slice(0, 28) + "…" : nextEvent}»` : "ما فيه فعالية قادمة"}
            </button>
            <button className={btn.secondary} onClick={() => setComposing(!composing)}><Mail aria-hidden className="size-4" strokeWidth={1.75} /> إيميل شخصي</button>
            <Link href={`/app/members/${r.membershipId}`} className={btn.ghost}>ملف العضو</Link>
          </div>
          {composing && (
            <div className="space-y-2">
              <input value={subject} onChange={(e) => setSubject(e.target.value)} className="min-h-11 w-full rounded-2xl border border-night-700 bg-night-950 px-4" aria-label="عنوان الرسالة" />
              <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={4} className="w-full rounded-2xl border border-night-700 bg-night-950 p-3" aria-label="نص الرسالة" />
              <button className={btn.primary} disabled={pending} onClick={() => run(() => personalEmailAction(r.membershipId, subject, body), () => setComposing(false))}>إرسال</button>
            </div>
          )}
          {note}
        </div>
      )}
    </li>
  );
}
