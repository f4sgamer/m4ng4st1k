"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { logout } from "@/app/hesap-islemleri";
import type { SearchSuggestion } from "@/db/queries";
import { formatPrice, volumeName } from "@/lib/text";

type MobileUser = { email: string; handle: string | null; role: string } | null;
type Sheet = "menu" | "search" | "account" | null;

/** Ortadaki parlayan tuşun üstten alta açtığı menü sırası (kullanıcı tasarımına birebir uygun). */
const CENTER_MENU_ITEMS = [
  { href: "/", label: "Ana Sayfa", sub: "En yeni mangalar ve gerçek indirimler", icon: "M3 11 12 4l9 7v9h-6v-6H9v6H3z" },
  { href: "/yayinevi", label: "Yayınevleri", sub: "Tüm yayınevleri ve vitrinleri", icon: "M4 19h16M6 19V7l6-3 6 3v12M10 11h4M10 15h4" },
  { href: "/haberler", label: "Haberler", sub: "Güncel Türkçe manga gelişmeleri", icon: "M5 5h14v14H5zM8 9h8M8 13h8M8 16h5" },
  { href: "/takvim", label: "Takvim", sub: "Aylık çıkışlar ve ön siparişler", icon: "M4 7h16v13H4zM8 3v4M16 3v4M4 11h16" },
] as const;

const ACCOUNT_ITEMS = [
  { href: "/kitapligim", label: "Kitaplığım", sub: "Özel kitaplığın ve not defterlerin", icon: "M5 4h3v16H5zM10 4h3v16h-3zM15.5 5l3-.8 3.5 15-3 .8z" },
  { href: "/kitapligim/alarmlar", label: "Alarmlarım", sub: "Fiyat ve stok bildirimlerin", icon: "M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0" },
  { href: "/kitapligim/takip", label: "Takip Ettiklerim", sub: "Takip ettiğin kitaplıklar ve seriler", icon: "M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 7a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm14 14v-2a4 4 0 0 0-3-3.87" },
  { href: "/hesap", label: "Profil Ayarları", sub: "Kullanıcı adı, paylaşım ve güvenlik", icon: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm7.4-1.8 1.6 1.2-1.8 3.1-1.9-.6a7.3 7.3 0 0 1-1.6.9l-.3 2H11.6l-.3-2a7.3 7.3 0 0 1-1.6-.9l-1.9.6-1.8-3.1 1.6-1.2a6.4 6.4 0 0 1 0-1.8L6 10.2l1.8-3.1 1.9.6a7.3 7.3 0 0 1 1.6-.9l.3-2h3.8l.3 2a7.3 7.3 0 0 1 1.6.9l1.9-.6 1.8 3.1-1.6 1.2a6.4 6.4 0 0 1 0 1.8z" },
] as const;

function MobileSearchSheet({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [data, setData] = useState<SearchSuggestion | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const t = setTimeout(() => inputRef.current?.focus(), 60);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const trimmed = q.trim();
    if (trimmed.length < 2) { setData(null); return; }
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/ara/oneri?q=${encodeURIComponent(trimmed)}`, { signal: ctrl.signal })
        .then((r) => (r.ok ? (r.json() as Promise<SearchSuggestion>) : null))
        .then((d) => { if (d) setData(d); })
        .catch(() => {});
    }, 160);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [q]);

  const rows = useMemo<{ key: string; href: string; title: string; sub: string; price?: string }[]>(() => {
    if (!data) return [];
    return [
      ...data.series.map((s) => ({
        key: `s-${s.slug}`, href: `/seri/${s.slug}`, title: s.title,
        sub: `Seri · ${s.publisher} · ${s.volumes} cilt`,
        price: s.minPrice !== null ? `${formatPrice(s.minPrice)}~` : undefined,
      })),
      ...data.volumes.map((v) => ({
        key: `v-${v.slug}`, href: `/manga/${v.slug}`, title: volumeName(v.title, v.number, v.label),
        sub: v.store ? `Cilt · ${v.store}` : "Stokta yok",
        price: v.price !== null ? formatPrice(v.price) : undefined,
      })),
      ...data.publishers.map((p) => ({
        key: `p-${p.slug}`, href: `/yayinevi/${p.slug}`, title: p.name,
        sub: `Yayınevi · ${p.series} seri`,
      })),
    ];
  }, [data]);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-lg font-bold">Manga Ara</h2>
        <button type="button" onClick={onClose} aria-label="Kapat" className="glass-btn h-8 w-8 rounded-full p-0 text-sm">✕</button>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onClose();
          router.push(q.trim() ? `/ara?q=${encodeURIComponent(q.trim())}` : "/ara");
        }}
        className="glass flex items-center gap-1.5 rounded-full p-1"
      >
        <input
          ref={inputRef}
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Seri, cilt, yazar veya ISBN…"
          className="min-w-0 flex-1 bg-transparent px-3.5 py-2 text-base text-ink placeholder:text-muted focus:outline-none"
        />
        <button type="submit" className="btn-primary shrink-0 px-4 py-2 text-xs">Ara</button>
      </form>

      {rows.length > 0 ? (
        <ul className="max-h-64 space-y-1 overflow-y-auto pr-1">
          {rows.map((r) => (
            <li key={r.key}>
              <Link
                href={r.href}
                onClick={onClose}
                className="flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-sm hover:bg-black/8 dark:hover:bg-white/10"
              >
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{r.title}</span>
                  <span className="block truncate text-[11px] text-muted">{r.sub}</span>
                </span>
                {r.price && <span className="shrink-0 font-mono text-xs font-bold text-price">{r.price}</span>}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex flex-wrap gap-2 pt-1">
          <Link href="/ara?sirala=indirim" onClick={onClose} className="glass-btn rounded-full px-3 py-1.5 text-xs">Gerçek indirimler</Link>
          <Link href="/ara?sirala=yeni" onClick={onClose} className="glass-btn rounded-full px-3 py-1.5 text-xs">En yeniler</Link>
          <Link href="/tara" onClick={onClose} className="glass-btn rounded-full px-3 py-1.5 text-xs">Barkod (ISBN) tara</Link>
          <Link href="/kesfet" onClick={onClose} className="glass-btn rounded-full px-3 py-1.5 text-xs">Fiyat aralığına göre keşfet</Link>
        </div>
      )}
    </div>
  );
}

function Bar({ here, user }: { here: string; user: MobileUser }) {
  const [sheet, setSheet] = useState<Sheet>(null);

  useEffect(() => {
    setSheet(null);
  }, [here]);

  useEffect(() => {
    if (!sheet) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setSheet(null); };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [sheet]);

  const toggle = (s: Sheet) => setSheet((cur) => (cur === s ? null : s));

  const isSeries = here === "/manga" || here.startsWith("/seri/") || here.startsWith("/manga/");
  const isBot = here.startsWith("/oneri-botu");
  const isAccount = here.startsWith("/kitapligim") || here.startsWith("/hesap") || here === "/giris";
  const isSearch = here.startsWith("/ara");

  return (
    <>
      {/* Yukarı açılan şeffaf Liquid Glass mobil çekmeceler */}
      {sheet && (
        <div
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-xs md:hidden"
          onClick={() => setSheet(null)}
          aria-hidden
        />
      )}

      {sheet && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={sheet === "menu" ? "Hızlı menü" : sheet === "search" ? "Manga arama" : "Hesabım"}
          className="glass-strong fixed inset-x-3 bottom-[calc(5.15rem+env(safe-area-inset-bottom))] z-50 max-h-[72dvh] overflow-y-auto p-4 shadow-2xl md:hidden"
        >
          {sheet === "menu" && (
            <div className="space-y-1.5">
              <div className="mb-2 flex items-center justify-between px-1">
                <span className="font-display text-base font-bold">Keşfet &amp; Bölümler</span>
                <button type="button" onClick={() => setSheet(null)} aria-label="Menüyü kapat" className="glass-btn h-7 w-7 rounded-full p-0 text-xs">✕</button>
              </div>
              {/* Üstten alta: Ana Sayfa, Yayınevleri, Haberler, Takvim */}
              {CENTER_MENU_ITEMS.map((item) => {
                const active = item.href === "/" ? here === "/" : here.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setSheet(null)}
                    className={`flex items-center gap-3 rounded-2xl border px-3.5 py-2.5 transition-colors ${
                      active
                        ? "border-accent bg-accent text-on-accent"
                        : "border-line bg-bg/45 hover:bg-black/10 dark:hover:bg-white/10"
                    }`}
                  >
                    <svg viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <path d={item.icon} />
                    </svg>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold leading-tight">{item.label}</span>
                      <span className={`block text-[11px] ${active ? "opacity-80" : "text-muted"}`}>{item.sub}</span>
                    </span>
                    <span aria-hidden className="text-sm opacity-65">›</span>
                  </Link>
                );
              })}

              <div className="grid grid-cols-2 gap-2 pt-2">
                <Link href="/kesfet" onClick={() => setSheet(null)} className="glass-btn justify-center py-2 text-xs">
                  Keşfet &amp; Bütçe
                </Link>
                <Link href="/tara" onClick={() => setSheet(null)} className="glass-btn justify-center py-2 text-xs">
                  Barkod (ISBN) Tara
                </Link>
              </div>
            </div>
          )}

          {sheet === "search" && <MobileSearchSheet onClose={() => setSheet(null)} />}

          {sheet === "account" && (
            <div className="space-y-2">
              <div className="flex items-center justify-between border-b border-line pb-2.5">
                <div className="min-w-0">
                  <h2 className="font-display text-lg font-bold">Hesabım</h2>
                  {user && (
                    <p className="truncate text-xs text-muted">
                      {user.handle ? `@${user.handle} · ` : ""}{user.email}
                    </p>
                  )}
                </div>
                <button type="button" onClick={() => setSheet(null)} aria-label="Kapat" className="glass-btn h-8 w-8 rounded-full p-0 text-xs">✕</button>
              </div>

              {user ? (
                <>
                  <ul className="space-y-1.5">
                    {ACCOUNT_ITEMS.map((item) => (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          onClick={() => setSheet(null)}
                          className="flex items-center gap-3 rounded-2xl border border-line bg-bg/45 px-3.5 py-2.5 hover:bg-black/10 dark:hover:bg-white/10"
                        >
                          <svg viewBox="0 0 24 24" className="size-5 shrink-0 text-accent2" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                            <path d={item.icon} />
                          </svg>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-bold leading-tight">{item.label}</span>
                            <span className="block text-[11px] text-muted">{item.sub}</span>
                          </span>
                          <span aria-hidden className="text-sm opacity-60">›</span>
                        </Link>
                      </li>
                    ))}
                    {user.role === "admin" && (
                      <li>
                        <Link
                          href="/yonetim"
                          onClick={() => setSheet(null)}
                          className="glass-btn w-full justify-center py-2 text-xs text-accent2"
                        >
                          Yönetim Paneli
                        </Link>
                      </li>
                    )}
                  </ul>
                  <form action={logout} className="pt-1">
                    <button type="submit" className="glass-btn glass-btn-danger w-full justify-center py-2 text-xs">
                      Çıkış yap
                    </button>
                  </form>
                </>
              ) : (
                <div className="space-y-3 py-2 text-center">
                  <p className="text-sm text-muted">
                    Özel kitaplığını oluşturmak, fiyat alarmı kurmak ve diğer koleksiyonerleri takip etmek için giriş yap.
                  </p>
                  <div className="flex gap-2">
                    <Link href="/giris" onClick={() => setSheet(null)} className="btn-primary flex-1 py-2.5 text-xs">
                      Giriş yap
                    </Link>
                    <Link href="/kayit" onClick={() => setSheet(null)} className="glass-btn flex-1 rounded-full py-2.5 text-xs">
                      Kayıt ol
                    </Link>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Şeffaf Liquid Glass 5'li Mobil Alt Bar:
          [Seriler] [Ara] [★ Parlayan Merkez Menü] [Öneri Botu] [Hesabım] */}
      <nav aria-label="Mobil alt menü" className="fixed inset-x-2.5 bottom-2.5 z-50 md:hidden">
        <div
          className="glass-strong grid grid-cols-5 items-center rounded-[1.65rem] px-1.5 py-1.5 pb-[calc(.375rem+env(safe-area-inset-bottom))]"
          style={{ background: "var(--glass-bg)" }}
        >
          {/* 1. En sol: Tüm Seriler */}
          <Link
            href="/manga"
            aria-current={isSeries ? "page" : undefined}
            className={`flex flex-col items-center gap-0.5 rounded-2xl py-1.5 transition-colors ${
              isSeries ? "bg-accent/14 font-bold text-ink" : "text-muted"
            }`}
          >
            <svg viewBox="0 0 24 24" className="size-[1.2rem]" fill="none" stroke="currentColor" strokeWidth="1.95" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M5 4h3v16H5zM10 4h3v16h-3zM15.5 5l3-.8 3.5 15-3 .8z" />
            </svg>
            <span className="text-[10px] font-semibold leading-none">Seriler</span>
          </Link>

          {/* 2. Sol-orta: Arama */}
          <button
            type="button"
            onClick={() => toggle("search")}
            aria-expanded={sheet === "search"}
            className={`flex cursor-pointer flex-col items-center gap-0.5 rounded-2xl py-1.5 transition-colors ${
              sheet === "search" || isSearch ? "bg-accent/14 font-bold text-ink" : "text-muted"
            }`}
          >
            <svg viewBox="0 0 24 24" className="size-[1.2rem]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <circle cx="10.5" cy="10.5" r="6.5" />
              <path d="m15.5 15.5 5 5" />
            </svg>
            <span className="text-[10px] font-semibold leading-none">Ara</span>
          </button>

          {/* 3. EN ORTA: Diğerlerinden ayrı şekilde parlayan özel menü tuşu */}
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => toggle("menu")}
              aria-label="Ana menüyü aç"
              aria-expanded={sheet === "menu"}
              className="mob-fab-glow -mt-5 flex h-13 w-13 cursor-pointer items-center justify-center rounded-full transition-transform active:scale-95"
            >
              {sheet === "menu" ? (
                <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" aria-hidden>
                  <path d="M6 6l12 12M18 6 6 18" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M4 7h11M4 12h16M4 17h11" />
                  <path d="M18.5 5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" fill="currentColor" stroke="none" />
                </svg>
              )}
            </button>
          </div>

          {/* 4. Ortanın hemen sağı: Manga Öneri Botu */}
          <Link
            href="/oneri-botu"
            aria-current={isBot ? "page" : undefined}
            className={`flex flex-col items-center gap-0.5 rounded-2xl py-1.5 transition-colors ${
              isBot ? "bg-accent/14 font-bold text-ink" : "text-muted"
            }`}
          >
            <svg viewBox="0 0 24 24" className="size-[1.2rem]" fill="none" stroke="currentColor" strokeWidth="1.95" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <rect x="4" y="8" width="16" height="11" rx="4" />
              <path d="M12 4v4M9 13.5h.01M15 13.5h.01M9.5 16.5c1 .8 4 .8 5 0" />
              <circle cx="12" cy="3.5" r="1" fill="currentColor" />
            </svg>
            <span className="text-[10px] font-semibold leading-none">Öneri Botu</span>
          </Link>

          {/* 5. En sağ: Hesabım */}
          <button
            type="button"
            onClick={() => toggle("account")}
            aria-expanded={sheet === "account"}
            className={`flex cursor-pointer flex-col items-center gap-0.5 rounded-2xl py-1.5 transition-colors ${
              sheet === "account" || isAccount ? "bg-accent/14 font-bold text-ink" : "text-muted"
            }`}
          >
            <svg viewBox="0 0 24 24" className="size-[1.2rem]" fill="none" stroke="currentColor" strokeWidth="1.95" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
              <circle cx="12" cy="7" r="4" />
            </svg>
            <span className="text-[10px] font-semibold leading-none">{user ? "Hesabım" : "Giriş"}</span>
          </button>
        </div>
      </nav>
    </>
  );
}

function Here({ user }: { user: MobileUser }) {
  return <Bar here={usePathname()} user={user} />;
}

export const MobileBar = ({ user }: { user: MobileUser }) => (
  <Suspense fallback={<Bar here="" user={user} />}>
    <Here user={user} />
  </Suspense>
);
