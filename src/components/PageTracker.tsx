"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { LAST_PAGE_KEY, isNeutralPage } from "@/lib/pageContext";

/** Remembers the last page the user looked at (this tab), so a change request can say which page it is about. */
export function PageTracker() {
  const pathname = usePathname();
  useEffect(() => {
    if (!pathname || isNeutralPage(pathname)) return;
    try {
      sessionStorage.setItem(LAST_PAGE_KEY, pathname);
    } catch {}
  }, [pathname]);
  return null;
}
