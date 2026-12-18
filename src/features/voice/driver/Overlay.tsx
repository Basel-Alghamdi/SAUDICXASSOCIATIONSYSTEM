"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Sparkles, Square } from "lucide-react";
import { driver } from "./store";
import { useI18n } from "@/lib/i18n/client";

type Box = { x: number; y: number; w: number; h: number };
const serverView = driver.get();

/**
 * «مدار» working on the page: a soft glow around the screen, a cursor that glides to each field and button,
 * a ring around what it's touching, and a bar at the top with «إيقاف». It never takes the clicks itself.
 */
export function DriverOverlay() {
  const { t } = useI18n();
  const v = useSyncExternalStore(driver.subscribe, driver.get, () => serverView);
  const [geo, setGeo] = useState<{ box: Box; x: number; y: number } | null>(null);

  // Follow the target every frame (the page may scroll under it).
  useEffect(() => {
    if (!v.active || !v.target) return;
    let raf = 0;
    const el = v.target;
    const tick = () => {
      if (!el.isConnected) return;
      const r = el.getBoundingClientRect();
      const rtl = getComputedStyle(el).direction === "rtl";
      const x = v.aim === "start" ? (rtl ? r.right - Math.min(36, r.width / 3) : r.left + Math.min(36, r.width / 3)) : r.left + r.width / 2;
      const y = r.top + Math.min(r.height / 2, 26);
      setGeo((g) =>
        g && g.box.x === r.left && g.box.y === r.top && g.box.w === r.width && g.box.h === r.height && g.x === x && g.y === y
          ? g
          : { box: { x: r.left, y: r.top, w: r.width, h: r.height }, x, y },
      );
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [v.active, v.target, v.aim]);

  if (!v.active) return null;
  // Before the first target: start near «مدار»'s chat at the bottom, then glide.
  const cur = geo ?? { x: innerWidth * 0.32, y: innerHeight - 140 };
  const box = v.target?.isConnected && geo ? geo.box : null;
  return (
    <div data-madar-ignore className="pointer-events-none fixed inset-0 z-[60]">
      <div className="madar-drive-glow absolute inset-0" />
      {box && (
        <div
          className={`absolute rounded-2xl transition-all duration-200 ${v.ring === "armed" ? "madar-drive-armed" : "madar-drive-ring"}`}
          style={{ left: box.x - 6, top: box.y - 6, width: box.w + 12, height: box.h + 12 }}
        />
      )}
      {v.clicks > 0 && <span key={v.clicks} className="madar-drive-ripple absolute size-10 rounded-full" style={{ left: cur.x - 20, top: cur.y - 20 }} />}
      <div
        className="absolute left-0 top-0 will-change-transform"
        style={{ transform: `translate(${cur.x}px, ${cur.y}px)`, transition: `transform ${v.moveMs}ms cubic-bezier(.22,.8,.26,1)` }}
      >
        <svg width="26" height="30" viewBox="0 0 26 30" className="-translate-x-[3px] -translate-y-[2px] drop-shadow-[0_4px_10px_rgba(60,40,200,.45)]" aria-hidden>
          <path d="M3 2 L3 24 L9 18.5 L13 27.5 L17.5 25.5 L13.6 16.8 L22 16.5 Z" fill="var(--color-indigo-500)" stroke="#fff" strokeWidth="2" strokeLinejoin="round" />
        </svg>
        <span className="absolute start-5 top-6 flex items-center gap-1 whitespace-nowrap rounded-full bg-indigo-500 px-2.5 py-1 text-xs font-bold text-on-accent shadow-lg">
          <Sparkles aria-hidden className="size-3" />
          {t("مدار")}
        </span>
      </div>
      <div className="absolute inset-x-0 top-16 flex justify-center px-3 lg:top-3">
        <div role="status" className="flex max-w-full items-center gap-3 rounded-full border border-violet-300 bg-night-900/95 py-1.5 pe-1.5 ps-4 shadow-xl backdrop-blur">
          <span className="relative flex size-2.5 shrink-0">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-indigo-500 opacity-60" />
            <span className="relative inline-flex size-2.5 rounded-full bg-indigo-500" />
          </span>
          <p className="min-w-0 truncate text-sm">
            <b className="font-bold">{t("مدار يشتغل على الصفحة")}</b>
            {v.note && <span className="text-mist"> · {t(v.note, { x: v.noteArg })}</span>}
          </p>
          <button
            type="button"
            onClick={() => driver.stop()}
            className="pointer-events-auto flex shrink-0 items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-sm font-semibold text-snow hover:bg-coral-400/20"
          >
            <Square aria-hidden className="size-3.5" />
            {t("إيقاف|stop")}
          </button>
        </div>
      </div>
    </div>
  );
}
