"use client";

import { Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";

/** Light/dark switch. The choice is stored on this device; without one the system setting is used. */
const KEY = "madar:theme";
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
const current = (): "light" | "dark" => {
  const set = document.documentElement.dataset.theme;
  if (set === "light" || set === "dark") return set;
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
};

/** Inline script for <head>: applies the saved choice before first paint (no flash). */
export const THEME_INIT_SCRIPT = `try{var t=localStorage.getItem("${KEY}");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

export function ThemeToggle({ className = "" }: { className?: string }) {
  const theme = useSyncExternalStore(subscribe, current, () => null);
  const next = theme === "light" ? "dark" : "light";
  const flip = () => {
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(KEY, next);
    } catch {}
    listeners.forEach((l) => l());
  };
  return (
    <button
      type="button"
      onClick={flip}
      aria-label={next === "light" ? "الوضع الفاتح" : "الوضع الداكن"}
      title={next === "light" ? "الوضع الفاتح" : "الوضع الداكن"}
      className={`inline-flex size-11 items-center justify-center rounded-xl text-mist transition hover:bg-slate-100 hover:text-snow ${className}`}
    >
      {theme === "light" ? <Moon aria-hidden className="size-5" strokeWidth={1.75} /> : <Sun aria-hidden className="size-5" strokeWidth={1.75} />}
    </button>
  );
}
