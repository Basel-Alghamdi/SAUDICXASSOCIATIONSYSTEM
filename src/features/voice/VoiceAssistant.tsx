"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Sparkles, SquarePen, X } from "lucide-react";
import { useMadar } from "./MadarProvider";
import { Composer, Transcript } from "./MadarChat";
import { useI18n } from "@/lib/i18n/client";
import { driver } from "./driver/store";

/**
 * «مدار» on every /app page except home (home is the full chat). Same conversation as the home chat: when «مدار»
 * opens a page for you, the conversation (and a running call) continues here, in a panel docked beside the page
 * (design v2: the chat docks beside the content instead of covering it; a small «مدار» button in the corner opens it
 * from any page).
 */
const fab =
  "fixed bottom-24 end-4 z-40 flex size-14 items-center justify-center rounded-xl bg-action text-on-accent shadow-float transition hover:bg-action-hover active:scale-95 lg:bottom-6 lg:end-6";

export function VoiceAssistant() {
  const m = useMadar();
  const pathname = usePathname();
  const { t } = useI18n();
  const list = useRef<HTMLDivElement>(null);
  const count = m?.lines.length ?? 0;

  // A call or a fresh answer after «مدار» navigated here: show the panel, and keep it open (the user may need
  // to answer «مدار»'s question) until they close it.
  const active = !!m && (m.inCall || (count > 0 && m.status !== null));
  const [kept, setKept] = useState(false);
  const [open, setOpen] = useState(false); // opened by hand with the «مدار» button
  if (active && !kept && pathname !== "/app") setKept(true);
  const driving = useSyncExternalStore(driver.subscribe, () => driver.get().active, () => false);
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: "smooth" });
  }, [count, m?.status]);

  if (!m || pathname === "/app") return null;
  if (!m.enabled) {
    return (
      <Link href="/app/tickets/new" className={fab} aria-label={t("مدار (وضع تجريبي) — طلب جديد")}>
        <Sparkles aria-hidden className="size-6" />
      </Link>
    );
  }
  // «مدار» on every page: a button in the corner opens the chat beside the page.
  if (!(open || active || kept || driving)) {
    return (
      <button onClick={() => setOpen(true)} className={fab} aria-label={t("افتح مدار")}>
        <Sparkles aria-hidden className="size-6" />
        {count > 0 && <span aria-hidden className="absolute -top-1 -end-1 size-3 rounded-full bg-success-dot ring-2 ring-page" />}
      </button>
    );
  }
  return (
    <section
      aria-label={t("مدار")}
      data-madar-panel
      className="madar-panel fixed inset-x-2 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 flex max-h-[55dvh] flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-panel lg:sticky lg:inset-auto lg:top-0 lg:z-auto lg:h-dvh lg:max-h-none lg:w-[380px] lg:shrink-0 lg:rounded-none lg:border-y-0 lg:border-e-0 lg:border-s lg:shadow-none"
    >
      {/* Fixed-width inside, so the content doesn't squeeze while the panel slides open. */}
      <div className="madar-panel__inner flex min-h-0 flex-1 flex-col lg:w-[380px]">
      <header className="flex items-center gap-2 border-b border-line px-4 py-3">
        <span aria-hidden className="flex size-8 items-center justify-center rounded-lg bg-selected text-fg-brand"><Sparkles className="size-4" /></span>
        <p className="flex-1 font-semibold">{t("مدار")}</p>
        <Link href="/app" className="btn btn--ghost btn--sm">{t("فتح المحادثة كاملة")}</Link>
        <button
          type="button"
          onClick={m.newChat}
          aria-label={t("محادثة جديدة")}
          title={t("محادثة جديدة")}
          className="flex size-8 items-center justify-center rounded-lg text-fg-3 hover:bg-hover hover:text-fg"
        >
          <SquarePen aria-hidden className="size-4" />
        </button>
        <button
          onClick={() => {
            setKept(false);
            setOpen(false);
            if (m.inCall) m.endCall();
            driver.stop();
          }}
          aria-label={t("إغلاق")}
          className="flex size-8 items-center justify-center rounded-lg text-fg-3 hover:bg-hover hover:text-fg"
        >
          <X aria-hidden className="size-4" />
        </button>
      </header>
      <div ref={list} className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        {count ? <Transcript lines={m.lines.slice(-30)} status={m.status} compact /> : <p className="text-sm text-fg-3">{t("اسأل مدار عن أي شيء، أو اطلب منه يسوي لك شيء.")}</p>}
      </div>
      <div className="px-3 pb-3 pt-1">
        <Composer compact />
      </div>
      </div>
    </section>
  );
}
