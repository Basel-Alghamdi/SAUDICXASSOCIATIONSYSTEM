"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";

type A = { id: string; text: string; tone: "info" | "success" | "warning"; link_url: string | null };
const TONE = { info: "bg-indigo-500 text-snow", success: "bg-mint-300 text-ink", warning: "bg-cream-200 text-ink" };

/** In-app announcements (from «الحملات والإشعارات»). Dismissed ones are remembered on this device. */
const KEY = "madar:dismissed";
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
const read = () => localStorage.getItem(KEY) ?? "[]";

export function AnnouncementBanner({ items }: { items: A[] }) {
  const raw = useSyncExternalStore(subscribe, read, () => null);
  if (raw === null) return null;
  let hidden: string[] = [];
  try {
    hidden = JSON.parse(raw);
  } catch {
    hidden = [];
  }
  const show = items.filter((a) => !hidden.includes(a.id));
  if (!show.length) return null;
  const dismiss = (id: string) => {
    localStorage.setItem(KEY, JSON.stringify([...hidden, id].slice(-50)));
    listeners.forEach((l) => l());
  };
  return (
    <div className="space-y-2">
      {show.map((a) => (
        <div key={a.id} role="status" className={`flex items-center gap-3 rounded-2xl px-4 py-3 ${TONE[a.tone]}`}>
          <span aria-hidden>📣</span>
          <span className="flex-1 font-semibold">
            {a.link_url ? <Link href={a.link_url} className="underline">{a.text}</Link> : a.text}
          </span>
          <button onClick={() => dismiss(a.id)} aria-label="إخفاء الإعلان" className="flex size-9 items-center justify-center rounded-full hover:bg-black/10">✕</button>
        </div>
      ))}
    </div>
  );
}
