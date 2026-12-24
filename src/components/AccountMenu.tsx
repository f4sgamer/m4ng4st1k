"use client";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { logout } from "@/app/hesap-islemleri";

type UserBrief = {
  email: string;
  handle: string | null;
  role: string;
};

const MENU_ITEMS = [
  { href: "/kitapligim", label: "Kitaplığım", desc: "Özel rafın ve not defterlerin", icon: "M5 4h3v16H5zM10 4h3v16h-3zM15.5 5l3-.8 3.5 15-3 .8z" },
  { href: "/kitapligim/alarmlar", label: "Alarmlarım", desc: "Fiyat ve stok bildirimleri", icon: "M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0" },
  { href: "/akis", label: "Takip Akışım", desc: "Takip ettiğin rafların son hareketleri", icon: "M4 6h16M4 12h16M4 18h10" },
  { href: "/kitapligim/ozet", label: "Yıllık Özetim", desc: "Bu yılın manga özeti, paylaşılabilir kart", icon: "M3 3v18h18M7 15l4-4 3 3 5-6" },
  { href: "/kitapligim/takip", label: "Takip Ettiklerim", desc: "Takip ettiğin kitaplıklar ve seriler", icon: "M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 7a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm14 14v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" },
  { href: "/hesap", label: "Profil Ayarları", desc: "Kullanıcı adı, paylaşım ve güvenlik", icon: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm7.4-1.8 1.6 1.2-1.8 3.1-1.9-.6a7.3 7.3 0 0 1-1.6.9l-.3 2H11.6l-.3-2a7.3 7.3 0 0 1-1.6-.9l-1.9.6-1.8-3.1 1.6-1.2a6.4 6.4 0 0 1 0-1.8L6 10.2l1.8-3.1 1.9.6a7.3 7.3 0 0 1 1.6-.9l.3-2h3.8l.3 2a7.3 7.3 0 0 1 1.6.9l1.9-.6 1.8 3.1-1.6 1.2a6.4 6.4 0 0 1 0 1.8z" },
] as const;

/** Üst barın en sağındaki Hesabım açılır menüsü (giriş yapılmadıysa Giriş yap butonu). */
export function AccountMenu({ user }: { user: UserBrief | null }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [shift, setShift] = useState(0);

  // Menü ekran dışına taşarsa (ör. mobilde buton solda kalınca) yatayda içeri kaydır.
  useLayoutEffect(() => {
    if (!open) return setShift(0);
    const fit = () => {
      const el = menuRef.current;
      if (!el) return;
      const t = getComputedStyle(el).transform;
      const cur = t && t !== "none" ? new DOMMatrixReadOnly(t).m41 : 0;
      const r = el.getBoundingClientRect();
      const left = r.left - cur, right = r.right - cur;
      const vw = document.documentElement.clientWidth;
      setShift(left < 8 ? 8 - left : right > vw - 8 ? vw - 8 - right : 0);
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [open]);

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
      <Link href="/giris" className="mag-in1">
        Giriş yap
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
        className="mag-in1"
      >
        <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
          <circle cx="12" cy="7" r="4" />
        </svg>
        <span className="max-w-28 truncate max-md:sr-only">{user.handle ? `@${user.handle}` : "Hesabım"}</span>
        <span className={`text-[10px] transition-transform ${open ? "rotate-180" : ""}`} aria-hidden>▾</span>
      </button>

      {open && (
        <div
          ref={menuRef}
          role="menu"
          style={shift ? { transform: `translateX(${shift}px)` } : undefined}
          className="mag-panel-hard absolute top-full right-0 z-50 mt-2 w-72 max-w-[calc(100vw-1rem)] overflow-hidden p-2 text-ink"
        >
          <div className="border-b border-line px-3 py-2.5">
            <p className="truncate text-xs font-extrabold text-ink">
              {user.handle ? `@${user.handle}` : "Mangastik Üyesi"}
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
                  className="flex items-start gap-2.5 px-3 py-2 transition-colors hover:bg-black/8 dark:hover:bg-white/10"
                >
                  <svg viewBox="0 0 24 24" className="mt-0.5 size-4 shrink-0 text-accent2" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d={item.icon} />
                  </svg>
                  <span className="min-w-0">
                    <span className="block text-sm font-bold leading-tight text-ink">{item.label}</span>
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
                  className="flex items-center gap-2.5 px-3 py-2 text-sm font-bold text-accent2 hover:bg-black/8 dark:hover:bg-white/10"
                >
                  Yönetim Paneli
                </Link>
              </li>
            )}
          </ul>

          <div className="border-t border-line pt-1.5">
            <form action={logout}>
              <button
                type="submit"
                className="flex w-full cursor-pointer items-center justify-center px-3 py-2 text-xs font-bold text-muted transition-colors hover:bg-[var(--gbtn-danger-bg)] hover:text-price"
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
