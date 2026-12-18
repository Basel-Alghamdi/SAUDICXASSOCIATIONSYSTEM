"use client";

import { Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { useI18n } from "@/lib/i18n/client";

/** Light/dark switch. The choice is stored on this device; without one the system setting is used. */
const KEY = "madar:theme";
export type Theme = "light" | "dark";
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  const mq = window.matchMedia("(prefers-color-scheme: light)");
  mq.addEventListener("change", fn);
  return () => {
    listeners.delete(fn);
    mq.removeEventListener("change", fn);
  };
};
const current = (): Theme => {
  const set = document.documentElement.dataset.theme;
  if (set === "light" || set === "dark") return set;
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
};

/** Inline script for <head>: applies the saved choice before first paint (no flash). */
export const THEME_INIT_SCRIPT = `try{var t=localStorage.getItem("${KEY}");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

/** The current theme, or null before hydration (the server can't know it). */
export function useTheme(): Theme | null {
  return useSyncExternalStore(subscribe, current, () => null);
}

const REVEAL_MS = 750;
// Most the reveal advances in one frame: if the browser stalls while repainting the page in the new
// theme, the circle waits instead of jumping ahead, so it always visibly grows out of the button.
const MAX_FRAME_STEP_MS = 1000 / 60;

/** Radius of the circle centred at (x, y) that covers a w×h viewport. */
export function revealRadius(x: number, y: number, w: number, h: number) {
  return Math.hypot(Math.max(x, w - x), Math.max(y, h - y));
}

/** Switch theme. With `origin`, the new theme grows out of that element as a circle until it covers the screen. */
export function setTheme(next: Theme, origin?: Element | null) {
  const root = document.documentElement;
  const apply = () => {
    // Same style pass as the theme change, so per-element colour fades never start.
    root.classList.add("madar-theme-switching");
    root.dataset.theme = next;
    try {
      localStorage.setItem(KEY, next);
    } catch {}
    // Render the new icons now, so the transition snapshots the page fully in the new theme.
    flushSync(() => listeners.forEach((l) => l()));
  };
  const cleanup = () => root.classList.remove("madar-theme-switching");

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!origin || reduceMotion || typeof document.startViewTransition !== "function") {
    apply();
    requestAnimationFrame(() => requestAnimationFrame(cleanup));
    return;
  }

  const { left, top, width, height } = origin.getBoundingClientRect();
  const x = left + width / 2;
  const y = top + height / 2;
  const radius = revealRadius(x, y, window.innerWidth, window.innerHeight);

  let settled = false;
  const transition = document.startViewTransition(apply);
  transition.ready
    .then(() => {
      const reveal = root.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: REVEAL_MS, easing: "ease-in-out", pseudoElement: "::view-transition-new(root)" },
      );
      reveal.pause();
      let elapsed = 0;
      let last: number | undefined;
      const step = (now: number) => {
        if (settled) return;
        if (last !== undefined) elapsed += Math.min(now - last, MAX_FRAME_STEP_MS);
        last = now;
        if (elapsed >= REVEAL_MS) return reveal.finish();
        reveal.currentTime = elapsed;
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    })
    .catch(() => {});
  const settle = () => {
    settled = true;
    cleanup();
  };
  transition.finished.then(settle, settle);
}

export function ThemeToggle({ className = "" }: { className?: string }) {
  const theme = useTheme();
  const next = theme === "light" ? "dark" : "light";
  const { t } = useI18n();
  const label = next === "light" ? t("الوضع الفاتح") : t("الوضع الداكن");
  return (
    <button
      type="button"
      onClick={(e) => setTheme(next, e.currentTarget)}
      aria-label={label}
      title={label}
      className={`inline-flex size-11 items-center justify-center rounded-xl text-mist transition hover:bg-slate-100 hover:text-snow ${className}`}
    >
      {theme === "light" ? <Moon aria-hidden className="size-5" strokeWidth={1.75} /> : <Sun aria-hidden className="size-5" strokeWidth={1.75} />}
    </button>
  );
}
