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
        <h2 className="font-display text-lg">Manga Ara</h2>
        <button type="button" onClick={onClose} aria-label="Kapat" className="glass-btn h-10 w-10 p-0 text-sm">✕</button>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onClose();
          router.push(q.trim() ? `/ara?q=${encodeURIComponent(q.trim())}` : "/ara");
        }}
        className="mag-sf"
      >
        <input
          ref={inputRef}
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Seri, cilt, yazar veya ISBN"
          style={{ height: 46, fontSize: 16, padding: "0 12px" }}
        />
        <button type="submit" style={{ padding: "0 18px", fontSize: 14 }}>Ara</button>
      </form>

      {rows.length > 0 ? (
        <ul className="max-h-64 divide-y divide-line overflow-y-auto pr-1">
          {rows.map((r) => (
            <li key={r.key}>
              <Link
                href={r.href}
                onClick={onClose}
                className="flex min-h-11 items-center justify-between gap-3 px-2 py-2.5 text-sm hover:bg-black/8 dark:hover:bg-white/10"
              >
                <span className="min-w-0">
                  <span className="block truncate font-bold">{r.title}</span>
                  <span className="block truncate text-xs text-muted">{r.sub}</span>
                </span>
                {r.price && <span className="shrink-0 font-display text-sm text-price">{r.price}</span>}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex flex-wrap gap-2 pt-1">
          <Link href="/ara?sirala=indirim" onClick={onClose} className="glass-btn px-3 py-1.5 text-xs">Gerçek indirimler</Link>
          <Link href="/ara?sirala=yeni" onClick={onClose} className="glass-btn px-3 py-1.5 text-xs">En yeniler</Link>
          <Link href="/tara" onClick={onClose} className="glass-btn px-3 py-1.5 text-xs">Barkod (ISBN) tara</Link>
          <Link href="/kesfet" onClick={onClose} className="glass-btn px-3 py-1.5 text-xs">Fiyata göre keşfet</Link>
        </div>
      )}
    </div>
  );
}

function Bar({ here, user, showSecondhand }: { here: string; user: MobileUser; showSecondhand: boolean }) {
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
  const isAssistant = here.startsWith("/oneri-asistani") || here.startsWith("/oneri-botu");
  const isAccount = here.startsWith("/kitapligim") || here.startsWith("/hesap") || here === "/giris";
  const isSearch = here.startsWith("/ara");

  return (
    <>
      {/* Yukarı açılan dergi mobil çekmeceleri */}
      {sheet && (
        <div
          className="fixed inset-0 z-[48] bg-black/60 md:hidden"
          onClick={() => setSheet(null)}
          aria-hidden
        />
      )}

      {sheet && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={sheet === "menu" ? "Hızlı menü" : sheet === "search" ? "Manga arama" : "Hesabım"}
          className="mag-panel-hard fixed inset-x-3 bottom-[calc(5.1rem+env(safe-area-inset-bottom))] z-50 max-h-[74dvh] overflow-y-auto p-4 text-ink md:hidden"
        >
          {sheet === "menu" && (
            <div className="space-y-1.5">
              <div className="mb-2 flex items-center justify-between px-0.5">
                <span className="font-display text-base">Keşfet &amp; Bölümler</span>
                <button type="button" onClick={() => setSheet(null)} aria-label="Menüyü kapat" className="glass-btn h-10 w-10 p-0 text-xs">✕</button>
              </div>
              {/* Üstten alta: Ana Sayfa, Yayınevleri, Haberler, Takvim */}
              {CENTER_MENU_ITEMS.map((item) => {
                const active = item.href === "/" ? here === "/" : here.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setSheet(null)}
                    className={`flex min-h-12 items-center gap-3 border-2 px-3.5 py-2.5 transition-colors ${
                      active
                        ? "border-accent bg-accent text-on-accent"
                        : "border-[var(--mag-border)] bg-bg hover:bg-[var(--mag-yl-bg)]"
                    }`}
                  >
                    <svg viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <path d={item.icon} />
                    </svg>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-extrabold leading-tight">{item.label}</span>
                      <span className={`block text-xs ${active ? "opacity-85" : "text-muted"}`}>{item.sub}</span>
                    </span>
                    <span aria-hidden className="text-sm font-bold opacity-70">›</span>
                  </Link>
                );
              })}

              <div className={`grid gap-2 pt-2 ${showSecondhand ? "grid-cols-3" : "grid-cols-2"}`}>
                <Link href="/kesfet" onClick={() => setSheet(null)} className="glass-btn justify-center px-2 py-2 text-xs">
                  Keşfet
                </Link>
                <Link href="/tara" onClick={() => setSheet(null)} className="glass-btn justify-center px-2 py-2 text-xs">
                  ISBN Tara
                </Link>
                {showSecondhand && (
                  <Link href="/ikinci-el" onClick={() => setSheet(null)} className="glass-btn justify-center px-2 py-2 text-xs">
                    İkinci El
                  </Link>
                )}
              </div>
            </div>
          )}

          {sheet === "search" && <MobileSearchSheet onClose={() => setSheet(null)} />}

          {sheet === "account" && (
            <div className="space-y-2">
              <div className="flex items-center justify-between border-b-2 border-[var(--mag-border)] pb-2.5">
                <div className="min-w-0">
                  <h2 className="font-display text-lg">Hesabım</h2>
                  {user && (
                    <p className="truncate text-xs text-muted">
                      {user.handle ? `@${user.handle} · ` : ""}{user.email}
                    </p>
                  )}
                </div>
                <button type="button" onClick={() => setSheet(null)} aria-label="Kapat" className="glass-btn h-10 w-10 p-0 text-xs">✕</button>
              </div>

              {user ? (
                <>
                  <ul className="space-y-1.5">
                    {ACCOUNT_ITEMS.map((item) => (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          onClick={() => setSheet(null)}
                          className="flex min-h-12 items-center gap-3 border-2 border-[var(--mag-border)] bg-bg px-3.5 py-2.5 hover:bg-[var(--mag-yl-bg)]"
                        >
                          <svg viewBox="0 0 24 24" className="size-5 shrink-0 text-accent2" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                            <path d={item.icon} />
                          </svg>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-extrabold leading-tight">{item.label}</span>
                            <span className="block text-xs text-muted">{item.sub}</span>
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
                    <Link href="/kayit" onClick={() => setSheet(null)} className="glass-btn flex-1 py-2.5 text-xs">
                      Kayıt ol
                    </Link>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Dergi 5'li Mobil Alt Bar:
          [Seriler] [Ara] [★ Merkez Menü] [Öneri Asistanı] [Hesabım] */}
      <nav aria-label="Mobil alt menü" className="fixed inset-x-0 bottom-0 z-[45] border-t-[3px] border-[var(--mag-border)] bg-[var(--c-card-solid)] text-ink md:hidden">
        <div className="grid grid-cols-5 items-center px-1.5 pt-1.5 pb-[calc(.4rem+env(safe-area-inset-bottom))]">
          {/* 1. En sol: Tüm Seriler */}
          <Link
            href="/manga"
            aria-current={isSeries ? "page" : undefined}
            className={`flex min-h-11 flex-col items-center justify-center gap-0.5 py-1 transition-colors ${
              isSeries ? "font-extrabold text-accent2" : "text-muted"
            }`}
          >
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M5 4h3v16H5zM10 4h3v16h-3zM15.5 5l3-.8 3.5 15-3 .8z" />
            </svg>
            <span className="text-[11px] font-bold leading-none">Seriler</span>
          </Link>

          {/* 2. Sol-orta: Arama */}
          <button
            type="button"
            onClick={() => toggle("search")}
            aria-expanded={sheet === "search"}
            className={`flex min-h-11 cursor-pointer flex-col items-center justify-center gap-0.5 py-1 transition-colors ${
              sheet === "search" || isSearch ? "font-extrabold text-accent2" : "text-muted"
            }`}
          >
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <circle cx="10.5" cy="10.5" r="6.5" />
              <path d="m15.5 15.5 5 5" />
            </svg>
            <span className="text-[11px] font-bold leading-none">Ara</span>
          </button>

          {/* 3. EN ORTA: Dergi merkez menü tuşu */}
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => toggle("menu")}
              aria-label="Ana menüyü aç"
              aria-expanded={sheet === "menu"}
              className="mob-fab-glow -mt-5 flex h-12 w-12 cursor-pointer items-center justify-center transition-transform active:scale-95"
            >
              {sheet === "menu" ? (
                <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
                  <path d="M6 6l12 12M18 6 6 18" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M4 7h11M4 12h16M4 17h11" />
                  <path d="M18.5 5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" fill="currentColor" stroke="none" />
                </svg>
              )}
            </button>
          </div>

          {/* 4. Ortanın hemen sağı: Yapay Zeka Manga Öneri Asistanı */}
          <Link
            href="/oneri-asistani"
            aria-current={isAssistant ? "page" : undefined}
            className={`flex min-h-11 flex-col items-center justify-center gap-0.5 py-1 transition-colors ${
              isAssistant ? "font-extrabold text-accent2" : "text-muted"
            }`}
          >
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M21 12a8 8 0 0 1-8 8H6l-3 2 1-4a8 8 0 1 1 17-6z" />
              <path d="M12 7.5l.9 2.2 2.2.9-2.2.9-.9 2.2-.9-2.2-2.2-.9 2.2-.9z" fill="currentColor" stroke="none" />
            </svg>
            <span className="text-[11px] font-bold leading-none">Asistan</span>
          </Link>

          {/* 5. En sağ: Hesabım */}
          <button
            type="button"
            onClick={() => toggle("account")}
            aria-expanded={sheet === "account"}
            className={`flex min-h-11 cursor-pointer flex-col items-center justify-center gap-0.5 py-1 transition-colors ${
              sheet === "account" || isAccount ? "font-extrabold text-accent2" : "text-muted"
            }`}
          >
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
              <circle cx="12" cy="7" r="4" />
            </svg>
            <span className="text-[11px] font-bold leading-none">{user ? "Hesabım" : "Giriş"}</span>
          </button>
        </div>
      </nav>
    </>
  );
}

function Here({ user, showSecondhand }: { user: MobileUser; showSecondhand: boolean }) {
  return <Bar here={usePathname()} user={user} showSecondhand={showSecondhand} />;
}

export const MobileBar = ({ user, showSecondhand = false }: { user: MobileUser; showSecondhand?: boolean }) => (
  <Suspense fallback={<Bar here="" user={user} showSecondhand={showSecondhand} />}>
    <Here user={user} showSecondhand={showSecondhand} />
  </Suspense>
);
