"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Sparkles, X } from "lucide-react";
import { MadarProvider, useMadar } from "@/features/voice/MadarProvider";
import { Composer, Transcript } from "@/features/voice/MadarChat";
import { DriverOverlay } from "@/features/voice/driver/Overlay";

/**
 * «مدار» for members and visitors on the public pages (home, memberships, events): the same assistant experience as
 * the staff one (chat, voice, working on the screen), with its own agent, public tools and an email code before
 * anything personal. A button in the corner opens it; it floats over the page and keeps the conversation per tab.
 */
export function MemberMadar() {
  return (
    <MadarProvider enabled audience="member" userId="visitor" userName="زائر" userRole="عضو أو زائر">
      <Panel />
      <DriverOverlay />
    </MadarProvider>
  );
}

const SUGGESTIONS = ["وش الفرق بين المنتسب والسفير؟", "وش الفعاليات القادمة؟", "أبغى أعرف حالة عضويتي", "أبغى أنضم للجمعية"];

function Panel() {
  const m = useMadar();
  const [open, setOpen] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const count = m?.lines.length ?? 0;
  // A call, or «مدار» working on the page: keep the panel visible so the person can answer it.
  const busy = !!m && (m.inCall || m.status !== null);
  if (busy && !open) setOpen(true);
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: "smooth" });
  }, [count, m?.status]);

  if (!m || !m.enabled) return null;
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="افتح مدار، مساعد الأعضاء"
        data-madar-ignore
        className="fixed bottom-5 end-5 z-50 flex h-14 items-center gap-2 rounded-2xl bg-[var(--action-primary)] px-5 text-[15px] font-medium text-white shadow-[var(--shadow-2)] transition hover:bg-[var(--action-primary-hover)] active:scale-95"
      >
        <Sparkles aria-hidden className="size-5" />
        اسأل مدار
      </button>
    );
  }
  return (
    <section
      aria-label="مدار، مساعد الأعضاء والزوار"
      data-madar-panel
      className="ds2 member-madar-panel fixed inset-x-3 bottom-3 z-50 flex max-h-[min(640px,82dvh)] flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-panel sm:inset-x-auto sm:end-5 sm:bottom-5 sm:w-[400px]"
    >
      <header className="flex items-center gap-3 border-b border-line px-4 py-3">
        <span className="flex size-9 items-center justify-center rounded-lg bg-brand-subtle text-fg-brand">
          <Sparkles aria-hidden className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-fg">مدار</p>
          <p className="text-xs text-fg-3">مساعد ذكاء اصطناعي لأعضاء الجمعية وزوارها</p>
        </div>
        <button type="button" onClick={() => setOpen(false)} aria-label="إغلاق مدار" className="btn btn--ghost btn--sm" disabled={m.inCall}>
          <X aria-hidden className="size-4" />
        </button>
      </header>
      <div ref={list} className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        {count === 0 && !m.status ? (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-fg-2">أهلاً! اسألني عن العضويات والفعاليات، أو خلّني أساعدك تنضم أو تسجّل في فعالية. لمعلومات عضويتك الشخصية نتحقق من بريدك أولاً.</p>
            <div className="flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => (
                <button key={s} type="button" onClick={() => m.send(s)} className="rounded-full border border-line bg-surface px-3 py-1.5 text-sm text-fg hover:bg-hover">
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <Transcript lines={m.lines} status={m.status} compact />
        )}
      </div>
      <div className="border-t border-line p-3">
        <Composer compact />
      </div>
    </section>
  );
}

/**
 * Mounted once in the root layout so the conversation survives moving between public pages (home → events → an
 * event page). Shown on the public site only: home, memberships and joining, events.
 */
export function PublicMadar() {
  const path = usePathname() ?? "";
  return /^\/($|join(\/|$)|events(\/|$))/.test(path) ? <MemberMadar /> : null;
}
