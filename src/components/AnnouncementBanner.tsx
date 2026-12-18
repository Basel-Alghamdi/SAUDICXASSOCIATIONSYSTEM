"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { Megaphone, X } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";

type A = { id: string; text: string; tone: "info" | "success" | "warning"; link_url: string | null };
const TONE = {
  info: "border-brand-200 bg-brand-50 text-snow [&_svg.lead]:text-brand-300",
  success: "border-emerald-200 bg-emerald-50 text-snow [&_svg.lead]:text-emerald-700",
  warning: "border-amber-200 bg-amber-50 text-snow [&_svg.lead]:text-amber-700",
};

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
  const { t } = useI18n();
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
        <div key={a.id} role="status" className={`flex items-center gap-3 rounded-xl border px-4 py-2.5 ${TONE[a.tone]}`}>
          <Megaphone aria-hidden className="lead size-5 shrink-0" strokeWidth={1.75} />
          <span className="flex-1 text-[15px]">
            {a.link_url ? <Link href={a.link_url} className="underline">{a.text}</Link> : a.text}
          </span>
          <button onClick={() => dismiss(a.id)} aria-label={t("إخفاء الإعلان")} className="flex size-9 items-center justify-center rounded-lg text-mist hover:bg-slate-100 hover:text-snow"><X aria-hidden className="size-4" /></button>
        </div>
      ))}
    </div>
  );
}
