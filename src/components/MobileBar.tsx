"use client";
import Link, { useLinkStatus } from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense } from "react";

const ITEMS = [
  { href: "/", label: "Ana sayfa", d: "M3 11 12 4l9 7v9h-6v-6H9v6H3z" },
  { href: "/manga", label: "Kitaplık", d: "M5 4h3v16H5zM10 4h3v16h-3zM15.5 5l3-.8 3.5 15-3 .8z" },
  { href: "/yayinevi", label: "Yayınevleri", d: "M4 20V9l8-5 8 5v11M8 20v-7m4 7v-7m4 7v-7M3 20h18" },
  { href: "/ara", label: "Ara", d: "M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zm5 11.5L21 21" },
  { href: "/ara?sirala=indirim", label: "İndirimler", d: "M6 18 18 6M8 9a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zm8 9a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z" },
];

/** Dokunur dokunmaz renk değişir; sayfa gelene kadar bekleme belli olur. */
function Face({ i, on }: { i: (typeof ITEMS)[number]; on: boolean }) {
  const { pending } = useLinkStatus();
  return (
    <span className={`flex flex-col items-center gap-1 ${pending ? "text-price" : on ? "text-ink" : "text-muted"}`}>
      <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={i.d} /></svg>
      {i.label}
    </span>
  );
}

function Bar({ here }: { here: string }) {
  return (
    <nav aria-label="Alt menü" className="fixed inset-x-0 bottom-0 z-20 flex border-t border-line bg-card pb-[env(safe-area-inset-bottom)] md:hidden">
      {ITEMS.map((i) => (
        <Link key={i.href} href={i.href} aria-current={here === i.href ? "page" : undefined} className="flex-1 py-2.5 text-center text-[11px]"><Face i={i} on={here === i.href} /></Link>
      ))}
    </nav>
  );
}
function Here() {
  const path = usePathname();
  const sort = useSearchParams().get("sirala");
  return <Bar here={path === "/ara" && sort === "indirim" ? "/ara?sirala=indirim" : path} />;
}

export const MobileBar = () => <Suspense fallback={<Bar here="" />}><Here /></Suspense>;
