"use client";
import { useEffect, useRef } from "react";

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

/**
 * Rahatsız etmeyen, düzen kayması (CLS) yaratmayan yatay AdSense reklam alanı.
 * - Pop-up, tam ekran geçiş veya yapışkan alt bant kullanmaz.
 * - Yayıncı kimliği veya slot tanımlı değilse DOM'da hiç yer kaplamaz.
 */
export function AdBanner({
  client,
  slot,
  className = "",
  label = "Reklam",
}: {
  client: string | null;
  slot: string | null;
  className?: string;
  label?: string;
}) {
  const pushed = useRef(false);

  useEffect(() => {
    if (!client || !slot || pushed.current) return;
    pushed.current = true;
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      // AdSense script henüz yüklenmediyse veya reklam engelleyici varsa sessizce geç.
    }
  }, [client, slot]);

  if (!client || !slot) return null;

  return (
    <aside
      aria-label={label}
      className={`border-2 border-dashed border-[var(--mag-border)] bg-[var(--c-card)] px-3 py-2.5 text-center ${className}`}
    >
      <p className="mb-1.5 text-[10px] font-semibold tracking-wider text-muted uppercase">{label}</p>
      <div className="mx-auto min-h-[90px] w-full max-w-[970px] overflow-hidden">
        <ins
          className="adsbygoogle block"
          style={{ display: "block" }}
          data-ad-client={client}
          data-ad-slot={slot}
          data-ad-format="horizontal"
          data-full-width-responsive="true"
        />
      </div>
    </aside>
  );
}
