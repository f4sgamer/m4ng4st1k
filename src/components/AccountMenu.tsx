"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { logout } from "@/app/hesap-islemleri";

type UserBrief = {
  email: string;
  handle: string | null;
  role: string;
};

const MENU_ITEMS = [
  { href: "/kitapligim", label: "Kitaplığım", desc: "Özel rafın ve not defterlerin", icon: "M5 4h3v16H5zM10 4h3v16h-3zM15.5 5l3-.8 3.5 15-3 .8z" },
  { href: "/kitapligim/alarmlar", label: "Alarmlarım", desc: "Fiyat ve stok bildirimleri", icon: "M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0" },
  { href: "/kitapligim/takip", label: "Takip Ettiklerim", desc: "Takip ettiğin kitaplıklar ve seriler", icon: "M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 7a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm14 14v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" },
  { href: "/hesap", label: "Profil Ayarları", desc: "Kullanıcı adı, paylaşım ve güvenlik", icon: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm7.4-1.8 1.6 1.2-1.8 3.1-1.9-.6a7.3 7.3 0 0 1-1.6.9l-.3 2H11.6l-.3-2a7.3 7.3 0 0 1-1.6-.9l-1.9.6-1.8-3.1 1.6-1.2a6.4 6.4 0 0 1 0-1.8L6 10.2l1.8-3.1 1.9.6a7.3 7.3 0 0 1 1.6-.9l.3-2h3.8l.3 2a7.3 7.3 0 0 1 1.6.9l1.9-.6 1.8 3.1-1.6 1.2a6.4 6.4 0 0 1 0 1.8z" },
] as const;

/** Üst barın en sağındaki Hesabım açılır menüsü (giriş yapılmadıysa Giriş butonu). */
export function AccountMenu({ user }: { user: UserBrief | null }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  if (!user) {
    return (
      <Link href="/giris" className="glass-btn rounded-full px-4 py-1.5 text-xs font-semibold">
        <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3" />
        </svg>
        Giriş
      </Link>
    );
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="glass-btn rounded-full px-3.5 py-1.5 text-xs font-semibold"
      >
        <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
          <circle cx="12" cy="7" r="4" />
        </svg>
        <span>Hesabım</span>
        <span className={`text-[10px] transition-transform ${open ? "rotate-180" : ""}`} aria-hidden>▾</span>
      </button>

      {open && (
        <div
          role="menu"
          className="glass-strong absolute top-full right-0 z-50 mt-2 w-72 overflow-hidden p-2 shadow-2xl"
        >
          <div className="border-b border-line px-3 py-2.5">
            <p className="truncate text-xs font-bold text-ink">
              {user.handle ? `@${user.handle}` : user.email}
            </p>
            <p className="truncate text-[11px] text-muted">{user.email}</p>
          </div>

          <ul className="my-1 space-y-0.5">
            {MENU_ITEMS.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  role="menuitem"
                  onClick={() => setOpen(false)}
                  className="flex items-start gap-2.5 rounded-xl px-3 py-2 transition-colors hover:bg-black/8 dark:hover:bg-white/10"
                >
                  <svg viewBox="0 0 24 24" className="mt-0.5 size-4 shrink-0 text-accent2" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d={item.icon} />
                  </svg>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold leading-tight text-ink">{item.label}</span>
                    <span className="block text-[11px] text-muted">{item.desc}</span>
                  </span>
                </Link>
              </li>
            ))}
            {user.role === "admin" && (
              <li>
                <Link
                  href="/yonetim"
                  role="menuitem"
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold text-accent2 hover:bg-black/8 dark:hover:bg-white/10"
                >
                  Yönetim Paneli →
                </Link>
              </li>
            )}
          </ul>

          <div className="border-t border-line pt-1.5">
            <form action={logout}>
              <button
                type="submit"
                className="flex w-full cursor-pointer items-center justify-center rounded-xl px-3 py-2 text-xs font-semibold text-muted transition-colors hover:bg-red-600/12 hover:text-red-700 dark:hover:text-red-300"
              >
                Çıkış yap
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
