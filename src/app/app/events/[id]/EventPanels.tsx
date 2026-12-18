"use client";

import Link from "next/link";
import { Award } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { attendanceAction, decideAction, issueCertificatesAction, setFlagAction, type Result } from "../actions";
import { btn, cx } from "@/components/ui";
import { REG_STATUS, type RegStatus } from "@/features/events/model";

function useRun() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const run = (fn: () => Promise<Result>) =>
    start(async () => {
      const r = await fn();
      setMsg(r.ok ? { ok: true, text: r.message ?? "تم" } : { ok: false, text: r.error });
      router.refresh();
    });
  const note = msg && (
    <p role="status" className={cx("mt-3 rounded-2xl p-3 text-sm", msg.ok ? "bg-emerald-50 text-emerald-900" : "bg-rose-50 text-rose-800")}>{msg.text}</p>
  );
  return { pending, run, note };
}

export function CopyLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <a href={url} target="_blank" rel="noreferrer" className="ltr min-w-0 flex-1 truncate rounded-2xl border border-night-700 bg-night-950 px-4 py-3 text-sm text-cyan-300">{url}</a>
      <button
        type="button"
        className={btn.secondary}
        onClick={async () => {
          try {
            if (navigator.share) await navigator.share({ url });
            else await navigator.clipboard.writeText(url);
          } catch {
            await navigator.clipboard?.writeText(url);
          }
          setCopied(true);
        }}
      >
        {copied ? "تم ✓" : "مشاركة / نسخ"}
      </button>
    </div>
  );
}

export function EventFlags({ eventId, registrationOpen, autoAccept }: { eventId: string; registrationOpen: boolean; autoAccept: boolean }) {
  const { pending, run, note } = useRun();
  const toggle = (flag: "registration_open" | "auto_accept", label: string, value: boolean, hint: string) => (
    <label className="flex min-h-12 items-start gap-3">
      <input type="checkbox" checked={value} disabled={pending} onChange={(e) => run(() => setFlagAction(eventId, flag, e.target.checked))} className="mt-1 size-5 accent-indigo-500" />
      <span>
        {label}
        <span className="block text-sm text-mist">{hint}</span>
      </span>
    </label>
  );
  return (
    <div>
      {toggle("registration_open", "التسجيل مفتوح", registrationOpen, "اقفله إذا ما تبي تسجيلات جديدة.")}
      {toggle("auto_accept", "قبول تلقائي حتى اكتمال السعة", autoAccept, "يقبل المنتظرين أولاً بأول، وبعد الاكتمال قائمة انتظار.")}
      {note}
    </div>
  );
}

export function IssueCertificates({ eventId, disabled }: { eventId: string; disabled: boolean }) {
  const { pending, run, note } = useRun();
  return (
    <div>
      <button className={cx(btn.primary, "w-full sm:w-auto")} disabled={pending || disabled} onClick={() => run(() => issueCertificatesAction(eventId))}>
        {pending ? "جاري الإصدار والإرسال…" : "إصدار الشهادات"}
      </button>
      {disabled && !note && <p className="mt-2 text-sm text-mist">لا يوجد حاضرون بدون شهادة.</p>}
      {note}
    </div>
  );
}

type Reg = { id: string; name: string; email: string; phone: string | null; is_member: boolean; status: RegStatus; checked_in_at: string | null; is_demo: boolean; cert: string | null };

const TONE: Record<string, string> = {
  amber: "bg-amber-100 text-amber-900",
  green: "bg-emerald-100 text-emerald-900",
  blue: "bg-sky-100 text-sky-900",
  rose: "bg-rose-100 text-rose-900",
  slate: "bg-slate-100 text-slate-600",
};

export function Registrations({ eventId, regs, started }: { eventId: string; regs: Reg[]; started: boolean }) {
  const { pending, run, note } = useRun();
  const [filter, setFilter] = useState<"all" | RegStatus | "attended">(started ? "accepted" : "all");
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return regs.filter(
      (r) =>
        (filter === "all" || (filter === "attended" ? r.status === "accepted" && r.checked_in_at : r.status === filter)) &&
        (!s || r.name.toLowerCase().includes(s) || r.email.includes(s) || (r.phone ?? "").includes(s)),
    );
  }, [regs, filter, q]);
  const count = (k: string) => (k === "all" ? regs.length : k === "attended" ? regs.filter((r) => r.status === "accepted" && r.checked_in_at).length : regs.filter((r) => r.status === k).length);
  const tabs: [typeof filter, string][] = [
    ["all", "الكل"],
    ["pending", "بانتظار المراجعة"],
    ["accepted", started ? "المقبولون (الحضور)" : "المقبولون"],
    ["waitlisted", "الانتظار"],
    ["declined", "معتذر عنهم"],
    ...(started ? ([["attended", "حضروا"]] as [typeof filter, string][]) : []),
  ];

  return (
    <section aria-labelledby="regs" className="rounded-3xl border border-night-700 bg-night-900/90 p-4 sm:p-6">
      <h2 id="regs" className="font-black">التسجيلات</h2>
      {started && <p className="mt-1 text-sm text-mist">سجّل الحضور بالضغط على المربع، أو امسح رمز QR من إيميل الشخص بكاميرا جوالك.</p>}
      <div className="-mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1">
        {tabs.map(([k, label]) => (
          <button key={k} onClick={() => setFilter(k)} className={cx("flex min-h-10 shrink-0 items-center gap-2 rounded-full px-3 text-sm", filter === k ? "bg-brand-50 text-brand-300 ring-1 ring-inset ring-brand-200" : "border border-night-700 text-mist")}>
            {label} <span className="font-latin">{count(k)}</span>
          </button>
        ))}
      </div>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث بالاسم أو الإيميل أو الجوال" className="mt-3 min-h-11 w-full rounded-2xl border border-night-700 bg-night-950 px-4" />
      {note}
      <ul className="mt-3 divide-y divide-night-700">
        {shown.length === 0 && <li className="py-6 text-center text-mist">ما فيه أحد هنا.</li>}
        {shown.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-3 py-3">
            {started && r.status === "accepted" && (
              <input
                type="checkbox"
                aria-label={`حضر ${r.name}`}
                checked={Boolean(r.checked_in_at)}
                disabled={pending}
                onChange={(e) => run(() => attendanceAction(eventId, r.id, e.target.checked))}
                className="size-6 accent-mint-300"
              />
            )}
            <div className="min-w-0 flex-1">
              <p className="font-semibold">
                {r.name} {r.is_member && <span className="text-xs text-cream-200">· عضو</span>} {r.is_demo && <span className="text-xs text-violet-300">· تجريبي</span>}
              </p>
              <p className="ltr truncate text-start text-sm text-mist">{r.email}{r.phone ? ` · ${r.phone}` : ""}</p>
              {r.cert && <Link href={`/verify/${r.cert}`} className="text-xs text-cyan-300 underline"><Award aria-hidden className="inline size-4 align-[-2px]" strokeWidth={1.75} /> الشهادة</Link>}
            </div>
            <span className={cx("rounded-full px-2.5 py-0.5 text-xs font-semibold", TONE[REG_STATUS[r.status].tone])}>{REG_STATUS[r.status].label}</span>
            {!started && (
              <div className="flex w-full gap-2 sm:w-auto">
                {r.status !== "accepted" && <button disabled={pending} onClick={() => run(() => decideAction(eventId, r.id, "accepted"))} className="min-h-10 flex-1 rounded-full bg-indigo-500 px-4 text-sm font-black text-on-accent sm:flex-none">قبول</button>}
                {r.status === "pending" && <button disabled={pending} onClick={() => run(() => decideAction(eventId, r.id, "waitlisted"))} className="min-h-10 flex-1 rounded-full border border-night-700 px-3 text-sm sm:flex-none">انتظار</button>}
                {r.status !== "declined" && <button disabled={pending} onClick={() => run(() => decideAction(eventId, r.id, "declined"))} className="min-h-10 flex-1 rounded-full border border-night-700 px-3 text-sm text-coral-400 sm:flex-none">اعتذار</button>}
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
