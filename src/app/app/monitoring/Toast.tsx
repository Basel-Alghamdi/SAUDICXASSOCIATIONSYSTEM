"use client";

import { X } from "lucide-react";
import { useEffect } from "react";
import { useI18n } from "@/lib/i18n/client";

export type Note = { ok: boolean; text: string };

/**
 * The result of an action, floating at the bottom of the screen for a few seconds.
 * It floats (shadow allowed) so nothing on the page moves when it appears. `onClose` must be stable.
 */
export function Toast({ note, onClose }: { note: Note | null; onClose: () => void }) {
  const { t } = useI18n();
  useEffect(() => {
    if (!note) return;
    const id = setTimeout(onClose, 6000);
    return () => clearTimeout(id);
  }, [note, onClose]);
  if (!note) return null;
  return (
    <div
      role={note.ok ? "status" : "alert"}
      className="toast fixed inset-x-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-50 mx-auto w-fit max-w-[min(36rem,calc(100vw-2rem))] lg:bottom-6"
    >
      <span className="py-3">{t(note.text)}</span>
      <button type="button" onClick={onClose} aria-label={t("إغلاق")} className="-me-2 grid size-8 shrink-0 place-items-center rounded-md opacity-80 hover:opacity-100">
        <X aria-hidden className="size-4" strokeWidth={1.75} />
      </button>
    </div>
  );
}
