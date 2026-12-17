"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

/** Polls the ticket status and refreshes the page when it changes (live progress without websockets). */
export function LiveStatus({ ticketId, updatedAt, active }: { ticketId: string; updatedAt: string; active: boolean }) {
  const router = useRouter();
  const last = useRef(updatedAt);
  useEffect(() => {
    last.current = updatedAt;
  }, [updatedAt]);
  useEffect(() => {
    if (!active) return;
    const id = setInterval(async () => {
      if (document.hidden) return;
      try {
        const res = await fetch(`/api/tickets/${ticketId}/status`, { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { updatedAt: string };
        if (data.updatedAt !== last.current) {
          last.current = data.updatedAt;
          router.refresh();
        }
      } catch {
        /* offline: try again next tick */
      }
    }, 4000);
    return () => clearInterval(id);
  }, [ticketId, active, router]);
  return null;
}
