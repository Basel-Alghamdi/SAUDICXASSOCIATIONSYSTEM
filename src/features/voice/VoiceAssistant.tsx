"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Sparkles, X } from "lucide-react";
import { useMadar } from "./MadarProvider";
import { Composer, Transcript } from "./MadarChat";
import { useI18n } from "@/lib/i18n/client";
import { driver } from "./driver/store";

const fab = "fixed bottom-24 start-4 z-40 flex size-14 items-center justify-center rounded-2xl shadow-lg lg:bottom-8 lg:start-auto lg:end-8";

/**
 * «مدار» on every /app page except home (home is the full chat). Same conversation as the home chat:
 * when «مدار» opens a page for you, the conversation (and a running call) continues here.
 */
export function VoiceAssistant() {
  const m = useMadar();
  const pathname = usePathname();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const count = m?.lines.length ?? 0;

  // A call or a fresh answer after «مدار» navigated here: show the panel, and keep it open (the user may need
  // to answer «مدار»'s question) until they close it.
  const active = !!m && (m.inCall || (count > 0 && m.status !== null));
  const [kept, setKept] = useState(false);
  if (active && !kept && pathname !== "/app") setKept(true);
  const driving = useSyncExternalStore(driver.subscribe, () => driver.get().active, () => false);
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: "smooth" });
  }, [count, m?.status]);

  if (!m || pathname === "/app") return null;
  if (!m.enabled) {
    return (
      <Link href="/app/tickets/new" className={`${fab} bg-night-700 text-snow ring-1 ring-slate-300`} aria-label={t("مدار (وضع تجريبي) — طلب جديد")}>
        <Sparkles aria-hidden className="size-6" />
      </Link>
    );
  }

  const shown = open || active || kept;
  return (
    <>
      {!shown && (
        <button onClick={() => setOpen(true)} className={`${fab} bg-indigo-500 text-on-accent active:scale-95`} aria-label={t("افتح مدار")}>
          <Sparkles aria-hidden className="size-6" />
          {count > 0 && <span className="absolute -top-1 -end-1 size-3 rounded-full bg-mint-300 ring-2 ring-night-950" />}
        </button>
      )}
      {shown && (
        <section
          aria-label={t("مدار")}
          data-madar-panel
          className={`fixed inset-x-2 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 flex ${driving ? "max-h-[42dvh]" : "max-h-[70dvh]"} flex-col overflow-hidden rounded-2xl border border-slate-200 bg-night-900 shadow-2xl lg:inset-x-auto lg:bottom-6 lg:end-6 lg:w-[28rem]`}
        >
          <header className="flex items-center gap-2 border-b border-slate-200 px-4 py-3">
            <span aria-hidden className="flex size-8 items-center justify-center rounded-lg bg-indigo-500 text-on-accent"><Sparkles className="size-4" /></span>
            <p className="flex-1 font-semibold">{t("مدار")}</p>
            <Link href="/app" className="text-sm text-mist hover:text-snow">{t("فتح المحادثة كاملة")}</Link>
            <button onClick={() => { setOpen(false); setKept(false); if (m.inCall) m.endCall(); }} aria-label={t("إغلاق")} className="flex size-9 items-center justify-center rounded-lg text-mist hover:bg-slate-100 hover:text-snow">
              <X aria-hidden className="size-4" />
            </button>
          </header>
          <div ref={list} className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
            {count ? <Transcript lines={m.lines.slice(-20)} status={m.status} compact /> : <p className="text-sm text-mist">{t("اسأل مدار عن أي شيء، أو اطلب منه يسوي لك شيء.")}</p>}
          </div>
          <div className="px-3 pb-3 pt-1">
            <Composer compact />
          </div>
        </section>
      )}
    </>
  );
}
