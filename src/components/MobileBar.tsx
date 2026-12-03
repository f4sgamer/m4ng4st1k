"use client";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

const ITEMS = [
  { href: "/", label: "Ana sayfa", d: "M3 11 12 4l9 7v9h-6v-6H9v6H3z" },
  { href: "/ara", label: "Ara", d: "M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zm5 11.5L21 21" },
  { href: "/ikinci-el", label: "2. El", d: "M4 7h16l-1.5 11a2 2 0 0 1-2 1.7H7.5a2 2 0 0 1-2-1.7L4 7zm5-3h6a1 1 0 0 1 1 1v2H8V5a1 1 0 0 1 1-1z" },
  { href: "/haberler", label: "Haberler", d: "M5 5h14v14H5zM8 9h8M8 13h8M8 16h5" },
  { href: "/kitapligim", label: "Kitaplığım", d: "M5 4h3v16H5zM10 4h3v16h-3zM15.5 5l3-.8 3.5 15-3 .8z" },
];

function Face({ i, on }: { i: (typeof ITEMS)[number]; on: boolean }) {
  const { pending } = useLinkStatus();
  return (
    <span className={`flex flex-col items-center gap-0.5 rounded-full py-1.5 transition-colors ${pending ? "text-price" : on ? "bg-accent text-on-accent" : "text-muted"}`}>
      <svg viewBox="0 0 24 24" className="size-4.5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={i.d} /></svg>
      <span className="text-[10px] font-medium">{i.label}</span>
    </span>
  );
}

function Bar({ here }: { here: string }) {
  return (
    <nav aria-label="Alt menü" className="fixed inset-x-3 bottom-3 z-30 md:hidden">
      <div className="glass-strong flex items-center gap-1 rounded-full p-1.5 pb-[calc(.375rem+env(safe-area-inset-bottom))]">
        {ITEMS.map((i) => {
          const active = i.href === "/" ? here === "/" : here.startsWith(i.href);
          return <Link key={i.href} href={i.href} aria-current={active ? "page" : undefined} className="flex-1 text-center"><Face i={i} on={active} /></Link>;
        })}
      </div>
    </nav>
  );
}

function Here() {
  return <Bar here={usePathname()} />;
}

export const MobileBar = () => <Suspense fallback={<Bar here="" />}><Here /></Suspense>;
