"use client";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

/** Her sayfa geçişinde anonim ziyaret sinyali gönderir (çerez kullanmaz). */
export function VisitTracker() {
  const pathname = usePathname();
  const first = useRef(true);
  useEffect(() => {
    if (!pathname || pathname.startsWith("/yonetim")) return;
    const body = JSON.stringify({ p: pathname, r: first.current ? document.referrer : "" });
    first.current = false;
    try {
      const blob = new Blob([body], { type: "text/plain" });
      if (!navigator.sendBeacon?.("/api/ziyaret", blob)) {
        void fetch("/api/ziyaret", { method: "POST", body, keepalive: true }).catch(() => {});
      }
    } catch {}
  }, [pathname]);
  return null;
}
