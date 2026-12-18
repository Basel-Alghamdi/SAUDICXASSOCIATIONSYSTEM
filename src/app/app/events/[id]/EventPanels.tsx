"use client";

import Link from "next/link";
import { Award, Check, Copy, Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { attendanceAction, decideAction, issueCertificatesAction, setFlagAction, type Result } from "../actions";
import { Badge, btn, cx, type Tone } from "@/components/ui";
import { REG_STATUS, type RegStatus } from "@/features/events/model";
import { useI18n } from "@/lib/i18n/client";

type Note = { ok: boolean; text: string };

/**
 * The result of an action, floating at the bottom of the screen (so nothing on the page moves when it appears).
 * A success closes itself after a few seconds; an error stays until closed.
 */
function Toast({ note, onClose }: { note: Note | null; onClose: () => void }) {
  const { t } = useI18n();
  useEffect(() => {
    if (!note?.ok) return;
    const id = setTimeout(onClose, 6000);
    return () => clearTimeout(id);
  }, [note, onClose]);
  if (!note) return null;
  return (
    <div
      role={note.ok ? "status" : "alert"}
      className="toast fixed inset-x-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-50 mx-auto w-fit max-w-[min(36rem,calc(100vw-2rem))] lg:bottom-6"
    >
      <span className="py-3">{note.text}</span>
      <button type="button" onClick={onClose} aria-label={t("إغلاق")} className="-me-2 grid size-8 shrink-0 place-items-center rounded-md opacity-80 hover:opacity-100">
        <X aria-hidden className="size-4" strokeWidth={1.75} />
      </button>
    </div>
  );
}

function useRun() {
  const { t } = useI18n();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<Note | null>(null);
  const close = useCallback(() => setMsg(null), []);
  const run = (fn: () => Promise<Result>) =>
    start(async () => {
      const r = await fn();
      setMsg(r.ok ? { ok: true, text: r.message ? t(r.message) : t("تم") } : { ok: false, text: t(r.error) });
      router.refresh();
    });
  const note = <Toast note={msg} onClose={close} />;
  return { pending, run, note };
}

/** Two labels stacked in one cell: the button is as wide as the longer one, so it never resizes when the label swaps. */
function Swap({ on, off, active }: { on: string; off: string; active: boolean }) {
  return (
    <span className="grid">
      <span className={cx("col-start-1 row-start-1", active && "invisible")}>{off}</span>
      <span aria-hidden={!active} className={cx("col-start-1 row-start-1", !active && "invisible")}>{on}</span>
    </span>
  );
}

export function CopyLink({ url }: { url: string }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center gap-2">
      <a href={url} target="_blank" rel="noreferrer" dir="ltr" className="input flex min-w-0 flex-1 items-center text-[13px] text-fg-brand hover:underline">
        <span className="truncate">{url}</span>
      </a>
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
        {copied ? <Check aria-hidden className="size-4" strokeWidth={1.75} /> : <Copy aria-hidden className="size-4" strokeWidth={1.75} />}
        <Swap active={copied} on={t("تم ✓")} off={t("مشاركة / نسخ")} />
      </button>
    </div>
  );
}

export function EventFlags({ eventId, registrationOpen, autoAccept }: { eventId: string; registrationOpen: boolean; autoAccept: boolean }) {
  const { t } = useI18n();
  const { pending, run, note } = useRun();
  const toggle = (flag: "registration_open" | "auto_accept", label: string, value: boolean, hint: string) => (
    <label className="flex items-start gap-3">
      <input type="checkbox" checked={value} disabled={pending} onChange={(e) => run(() => setFlagAction(eventId, flag, e.target.checked))} className="mt-0.5 size-4 shrink-0 accent-action" />
      <span className="text-sm font-medium text-fg">
        {label}
        <span className="block text-[13px] font-normal leading-5 text-fg-3">{hint}</span>
      </span>
    </label>
  );
  return (
    <div className="flex flex-col gap-4">
      {toggle("registration_open", t("التسجيل مفتوح"), registrationOpen, t("اقفله إذا ما تبي تسجيلات جديدة."))}
      {toggle("auto_accept", t("قبول تلقائي حتى اكتمال السعة"), autoAccept, t("يقبل المنتظرين أولاً بأول، وبعد الاكتمال قائمة انتظار."))}
      {note}
    </div>
  );
}

export function IssueCertificates({ eventId, disabled }: { eventId: string; disabled: boolean }) {
  const { t } = useI18n();
  const { pending, run, note } = useRun();
  const issue = async (): Promise<Result> => {
    const r = await issueCertificatesAction(eventId);
    if (!r.ok || !r.result) return r;
    const { issued, alreadyHad, skippedDemo, notQualified } = r.result;
    const parts = [t("صدرت {n} شهادة", { n: issued })];
    if (alreadyHad) parts.push(t("{n} صادرة مسبقاً", { n: alreadyHad }));
    if (skippedDemo) parts.push(t("{n} لعناوين تجريبية لم تُرسل", { n: skippedDemo }));
    if (notQualified) parts.push(t("{n} لم يحضروا", { n: notQualified }));
    return { ok: true, message: parts.join(" · ") + "." };
  };
  return (
    <div>
      {/* While sending, a spinner replaces the label and the button keeps its width. */}
      <button type="button" className={btn.primary} disabled={pending || disabled} aria-busy={pending || undefined} onClick={() => run(issue)}>
        <Award aria-hidden className="size-4" strokeWidth={1.75} />
        {t("إصدار الشهادات")}
      </button>
      {pending && <span role="status" className="sr-only">{t("جاري الإصدار والإرسال…")}</span>}
      {disabled && <p className="mt-2 text-[13px] leading-5 text-fg-3">{t("لا يوجد حاضرون بدون شهادة.")}</p>}
      {note}
    </div>
  );
}

type Reg = { id: string; name: string; email: string; phone: string | null; is_member: boolean; status: RegStatus; checked_in_at: string | null; is_demo: boolean; cert: string | null };

const STATUS_TONE: Record<RegStatus, Tone> = { pending: "warning", accepted: "success", waitlisted: "info", declined: "danger", cancelled: "neutral" };

export function Registrations({ eventId, regs, started }: { eventId: string; regs: Reg[]; started: boolean }) {
  const { t } = useI18n();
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
    ["all", t("الكل")],
    ["pending", t("بانتظار المراجعة")],
    ["accepted", started ? t("المقبولون (الحضور)") : t("المقبولون")],
    ["waitlisted", t("الانتظار")],
    ["declined", t("معتذر عنهم")],
    ...(started ? ([["attended", t("حضروا")]] as [typeof filter, string][]) : []),
  ];
  const cols = started ? 4 : 3;

  return (
    <section aria-labelledby="regs" className="card min-w-0">
      <div className="flex flex-col gap-4 p-5">
        <div>
          <h2 id="regs" className="card__title">{t("التسجيلات")}</h2>
          {started && <p className="mt-1 text-sm text-fg-2">{t("سجّل الحضور بالضغط على المربع، أو امسح رمز QR من إيميل الشخص بكاميرا جوالك.")}</p>}
        </div>
        <div role="tablist" aria-label={t("تصفية")} className="tabs self-start">
          {tabs.map(([k, label]) => (
            <button key={k} type="button" role="tab" aria-selected={filter === k} aria-controls="regs-table" onClick={() => setFilter(k)} className="tab shrink-0">
              {label}
              <span className="tab__count">{count(k)}</span>
            </button>
          ))}
        </div>
        <label className="relative block sm:max-w-80">
          <Search aria-hidden className="pointer-events-none absolute inset-y-0 start-3 my-auto size-4 text-fg-3" strokeWidth={1.75} />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label={t("ابحث بالاسم أو الإيميل أو الجوال")}
            placeholder={t("ابحث بالاسم أو الإيميل أو الجوال")}
            className="input w-full ps-9"
          />
        </label>
      </div>

      <div className="ds-table-wrap rounded-t-none border-t border-line">
        <table id="regs-table" className="ds-table min-w-[560px]">
          <thead>
            <tr>
              {started && <th scope="col" className="w-20">{t("الحضور")}</th>}
              <th scope="col">{t("الاسم")}</th>
              <th scope="col" className="w-36">{t("الحالة")}</th>
              {started ? (
                <th scope="col" className="w-28">{t("الشهادة")}</th>
              ) : (
                <th scope="col" className="w-56">
                  <span className="sr-only">{t("إجراءات")}</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && (
              <tr>
                <td colSpan={cols} className="text-center text-fg-3">{t("ما فيه أحد هنا.")}</td>
              </tr>
            )}
            {shown.map((r) => (
              <tr key={r.id}>
                {started && (
                  <td>
                    {r.status === "accepted" && (
                      <input
                        type="checkbox"
                        aria-label={t("حضر {name}", { name: r.name })}
                        checked={Boolean(r.checked_in_at)}
                        disabled={pending}
                        onChange={(e) => run(() => attendanceAction(eventId, r.id, e.target.checked))}
                        className="block size-5 accent-action"
                      />
                    )}
                  </td>
                )}
                <th scope="row" className="py-2.5 font-normal">
                  <div className="flex min-w-0 flex-col">
                    <span className="flex flex-wrap items-center gap-1.5">
                      <span className="font-medium text-fg">{r.name}</span>
                      {r.is_member && <Badge tag>{t("عضو")}</Badge>}
                    </span>
                    <span className="truncate text-[13px] leading-5 text-fg-3">
                      <bdi dir="ltr">{r.email}{r.phone ? ` · ${r.phone}` : ""}</bdi>
                    </span>
                  </div>
                </th>
                <td>
                  <Badge tone={STATUS_TONE[r.status]}>{t(REG_STATUS[r.status].label)}</Badge>
                </td>
                {started ? (
                  <td>
                    {r.cert ? (
                      <Link href={`/verify/${r.cert}`} className="inline-flex items-center gap-1 text-sm font-medium text-fg-brand hover:underline">
                        <Award aria-hidden className="size-4" strokeWidth={1.75} />
                        {t("الشهادة")}
                      </Link>
                    ) : (
                      <span className="text-fg-3">—</span>
                    )}
                  </td>
                ) : (
                  <td>
                    <div className="flex justify-end gap-2">
                      {r.status !== "accepted" && (
                        <button type="button" disabled={pending} aria-label={t("قبول {name}", { name: r.name })} onClick={() => run(() => decideAction(eventId, r.id, "accepted"))} className={cx(btn.secondary, btn.sm)}>
                          {t("قبول")}
                        </button>
                      )}
                      {r.status === "pending" && (
                        <button type="button" disabled={pending} aria-label={t("انتظار {name}", { name: r.name })} onClick={() => run(() => decideAction(eventId, r.id, "waitlisted"))} className={cx(btn.secondary, btn.sm)}>
                          {t("انتظار")}
                        </button>
                      )}
                      {r.status !== "declined" && (
                        <button type="button" disabled={pending} aria-label={t("اعتذار {name}", { name: r.name })} onClick={() => run(() => decideAction(eventId, r.id, "declined"))} className={cx(btn.secondary, btn.sm, "enabled:text-danger-fg")}>
                          {t("اعتذار")}
                        </button>
                      )}
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {note}
    </section>
  );
}
