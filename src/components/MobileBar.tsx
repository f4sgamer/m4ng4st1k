"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { logout } from "@/app/hesap-islemleri";
import type { SearchSuggestion } from "@/db/queries";
import { cleanIsbn13, formatPrice, volumeName } from "@/lib/text";
import { ThemeToggle } from "./ThemeToggle";

type MobileUser = { email: string; handle: string | null; role: string } | null;

type IsbnLookupResult = {
  isbn: string;
  found: boolean;
  volume?: {
    id: number;
    slug: string;
    seriesTitle: string;
    seriesSlug: string;
    number: number;
    label: string | null;
    publisher: string;
    price: number | null;
    store: string | null;
    realDropPct?: number;
    oop: boolean;
  };
  status?: { loggedIn: boolean; owned: boolean; read: boolean; wish: boolean };
};

const RECENT_KEY = "mobil-son-aramalar";
const RECENT_MAX = 6;

function readRecent(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
}

function pushRecent(term: string): string[] {
  const t = term.trim();
  if (t.length < 2) return readRecent();
  const next = [t, ...readRecent().filter((x) => x.toLocaleLowerCase("tr") !== t.toLocaleLowerCase("tr"))].slice(0, RECENT_MAX);
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

/** Yalnızca rakam / boşluk / tire; 978-979 ile başlıyorsa ya da en az 9 haneyse → ISBN olarak yorumla. */
function isbnDigitsOf(q: string): string | null {
  const t = q.trim();
  if (!/^[\d\s-]+$/.test(t)) return null;
  const digits = t.replace(/\D/g, "");
  return digits.length >= 9 || (digits.length >= 4 && /^97[89]/.test(digits)) ? digits : null;
}

/* ------------------------------------------------------------------ */
/* Simgeler                                                             */
/* ------------------------------------------------------------------ */

function Icon({ d, className = "size-[22px]", sw = 2.1 }: { d: string; className?: string; sw?: number }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );
}

const I = {
  home: "M3 11 12 4l9 7v9h-6v-6H9v6H3z",
  series: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  shelf: "M5 4h3v16H5zM10 4h3v16h-3zM15.5 5l3-.8 3.5 15-3 .8z",
  menu: "M4 6.5h16M4 12h16M4 17.5h16",
  close: "M6 6l12 12M18 6 6 18",
  search: "M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5l5 5",
  back: "M15 5l-7 7 7 7",
  scan: "M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 8v8M10 8v8M13 8v5M16 8v8",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2",
  arrowUpLeft: "M17 17 7 7M7 15V7h8",
  compass: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm3.8 6.2-2.1 5.5-5.5 2.1 2.1-5.5 5.5-2.1z",
  calendar: "M4 7h16v13H4zM8 3v4M16 3v4M4 11h16",
  news: "M5 5h14v14H5zM8 9h8M8 13h8M8 16h5",
  publisher: "M4 19h16M6 19V7l6-3 6 3v12M10 11h4M10 15h4",
  tag: "M3 12V4h8l9 9-8 8-9-9zM7.5 7.5h.01",
  genre: "M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z",
  bag: "M6 7h12l-1 13H7L6 7zM9 7V5a3 3 0 0 1 6 0v2",
  bell: "M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0",
  users: "M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 7a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm14 14v-2a4 4 0 0 0-3-3.87",
  gear: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm7.4-1.8 1.6 1.2-1.8 3.1-1.9-.6a7.3 7.3 0 0 1-1.6.9l-.3 2H11.6l-.3-2a7.3 7.3 0 0 1-1.6-.9l-1.9.6-1.8-3.1 1.6-1.2a6.4 6.4 0 0 1 0-1.8L6 10.2l1.8-3.1 1.9.6a7.3 7.3 0 0 1 1.6-.9l.3-2h3.8l.3 2a7.3 7.3 0 0 1 1.6.9l1.9-.6 1.8 3.1-1.6 1.2a6.4 6.4 0 0 1 0 1.8z",
  shield: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z",
  logout: "M15 4h4v16h-4M10 8l-4 4 4 4M6 12h11",
  tent: "M12 3 3 11h18L12 3zM5 11v9h14v-9M10 20v-5h4v5",
  chat: "M21 12a8 8 0 0 1-8 8H6l-3 2 1-4a8 8 0 1 1 17-6z",
} as const;

/* ------------------------------------------------------------------ */
/* Tam ekran arama (üstten açılır → klavye içeriği örtmez)              */
/* ------------------------------------------------------------------ */

function SearchOverlay({
  open,
  inputRef,
  onClose,
}: {
  open: boolean;
  inputRef: React.RefObject<HTMLInputElement | null>;
  onClose: () => void;
}) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [data, setData] = useState<SearchSuggestion | null>(null);
  const [recent, setRecent] = useState<string[]>([]);

  const [isbnLoading, setIsbnLoading] = useState(false);
  const [isbnError, setIsbnError] = useState<string | null>(null);
  const [isbnResult, setIsbnResult] = useState<IsbnLookupResult | null>(null);
  const lastIsbnRef = useRef("");

  const isbnDigits = isbnDigitsOf(q);

  useEffect(() => {
    if (open) setRecent(readRecent());
  }, [open]);

  // Metin araması önerileri
  useEffect(() => {
    if (!open || isbnDigits) return;
    const trimmed = q.trim();
    if (trimmed.length < 2) {
      setData(null);
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/ara/oneri?q=${encodeURIComponent(trimmed)}`, { signal: ctrl.signal })
        .then((r) => (r.ok ? (r.json() as Promise<SearchSuggestion>) : null))
        .then((d) => {
          if (d) setData(d);
        })
        .catch(() => {});
    }, 160);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q, open, isbnDigits]);

  const lookupIsbn = useCallback(async (raw: string) => {
    const clean = cleanIsbn13(raw);
    if (!clean) {
      setIsbnResult(null);
      setIsbnError("Geçerli bir ISBN-13 gir (978 veya 979 ile başlayan 13 hane).");
      return;
    }
    lastIsbnRef.current = clean;
    setIsbnLoading(true);
    setIsbnError(null);
    setIsbnResult(null);
    try {
      const r = await fetch(`/api/isbn/${encodeURIComponent(clean)}`);
      const body = (await r.json().catch(() => null)) as (IsbnLookupResult & { error?: string }) | null;
      if (!r.ok && r.status !== 404) {
        setIsbnError(body?.error ?? "ISBN sorgulanamadı.");
        return;
      }
      setIsbnResult(body?.found && body.volume ? body : { isbn: clean, found: false });
    } catch {
      setIsbnError("Bağlantı kurulamadı. Lütfen tekrar dene.");
    } finally {
      setIsbnLoading(false);
    }
  }, []);

  // 13 hane tamamlanınca ISBN'i kendiliğinden sorgula
  useEffect(() => {
    if (!isbnDigits) {
      lastIsbnRef.current = "";
      setIsbnResult(null);
      setIsbnError(null);
      return;
    }
    if (isbnDigits.length === 13) {
      const valid = cleanIsbn13(isbnDigits);
      if (valid && valid !== lastIsbnRef.current) void lookupIsbn(valid);
    } else {
      lastIsbnRef.current = "";
      setIsbnResult(null);
    }
  }, [isbnDigits, lookupIsbn]);

  const rows = useMemo<{ key: string; href: string; title: string; sub: string; price?: string }[]>(() => {
    if (!data || isbnDigits || q.trim().length < 2) return [];
    return [
      ...data.series.map((s) => ({
        key: `s-${s.slug}`,
        href: `/seri/${s.slug}`,
        title: s.title,
        sub: `Seri · ${s.publisher} · ${s.volumes} cilt`,
        price: s.minPrice !== null ? `${formatPrice(s.minPrice)}~` : undefined,
      })),
      ...data.volumes.map((v) => ({
        key: `v-${v.slug}`,
        href: `/manga/${v.slug}`,
        title: volumeName(v.title, v.number, v.label),
        sub: v.store ? `Cilt · ${v.store}` : "Stokta yok",
        price: v.price !== null ? formatPrice(v.price) : undefined,
      })),
      ...data.publishers.map((p) => ({
        key: `p-${p.slug}`,
        href: `/yayinevi/${p.slug}`,
        title: p.name,
        sub: `Yayınevi · ${p.series} seri`,
      })),
    ];
  }, [data, isbnDigits, q]);

  const go = (term: string) => {
    const t = term.trim();
    if (t) setRecent(pushRecent(t));
    onClose();
    router.push(t ? `/ara?q=${encodeURIComponent(t)}` : "/ara");
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isbnDigits) {
      void lookupIsbn(isbnDigits);
      return;
    }
    inputRef.current?.blur();
    go(q);
  };

  const trimmed = q.trim();
  const showIdle = !isbnDigits && trimmed.length < 2;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Ara"
      aria-hidden={!open}
      inert={!open}
      className={`fixed inset-0 z-[60] flex flex-col bg-[var(--c-card-solid)] text-ink transition-[opacity,transform] duration-200 md:hidden ${
        open ? "translate-y-0 opacity-100" : "pointer-events-none -translate-y-3 opacity-0"
      }`}
    >
      {/* Arama satırı */}
      <form
        onSubmit={submit}
        role="search"
        className="flex items-center gap-2 border-b-[3px] border-[var(--mag-border)] bg-[var(--mag-cover-bg)] px-2.5 pt-[calc(.6rem+env(safe-area-inset-top))] pb-2.5"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Aramayı kapat"
          className="flex h-11 w-9 shrink-0 cursor-pointer items-center justify-center text-[var(--mag-cover-ink)]"
        >
          <Icon d={I.back} sw={2.6} />
        </button>
        <div className="flex h-11 min-w-0 flex-1 items-center border-[2.5px] border-[var(--mag-border)] bg-[var(--mag-sf-bg)]">
          <span className="pl-2.5 text-muted">
            <Icon d={I.search} className="size-[18px]" sw={2.4} />
          </span>
          <input
            ref={inputRef}
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Seri, cilt, yayınevi veya ISBN"
            aria-label="Seri, cilt, yayınevi veya ISBN ara"
            className="h-full min-w-0 flex-1 bg-transparent px-2 text-[16px] font-medium text-[var(--mag-sf-ink)] outline-none placeholder:text-muted [&::-webkit-search-cancel-button]:hidden"
          />
          {q && (
            <button
              type="button"
              onClick={() => {
                setQ("");
                inputRef.current?.focus();
              }}
              aria-label="Aramayı temizle"
              className="flex h-full w-9 shrink-0 cursor-pointer items-center justify-center text-muted"
            >
              <Icon d={I.close} className="size-4" sw={2.6} />
            </button>
          )}
        </div>
        <Link
          href="/tara?kamera=1"
          onClick={onClose}
          aria-label="Barkod veya karekod tarat"
          className="flex h-11 w-11 shrink-0 items-center justify-center border-[2.5px] border-[var(--mag-border)] bg-[var(--mag-yellow)] text-[#15152b]"
        >
          <Icon d={I.scan} className="size-[22px]" sw={2.1} />
        </Link>
      </form>

      <div className="flex-1 overflow-y-auto overscroll-contain px-3 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
        {/* ISBN modu: yalnızca rakam yazıldığında */}
        {isbnDigits && (
          <div className="space-y-2.5" aria-live="polite">
            <p className="flex items-center justify-between gap-2 text-xs font-bold text-muted">
              <span>ISBN araması</span>
              <span className="font-mono">{isbnDigits.length}/13 hane</span>
            </p>
            {isbnDigits.length < 13 && !isbnLoading && !isbnError && (
              <p className="border-2 border-[var(--mag-border)] bg-bg px-3 py-2.5 text-xs text-muted">
                Arka kapaktaki barkodun altındaki 13 haneli kodu yaz ya da{" "}
                <Link href="/tara?kamera=1" onClick={onClose} className="font-extrabold text-ink underline">
                  kamerayla tarat
                </Link>
                .
              </p>
            )}
            {isbnLoading && (
              <p className="border-2 border-[var(--mag-border)] bg-bg px-3 py-2.5 text-xs font-bold text-muted">
                ISBN sorgulanıyor, güncel mağaza fiyatları getiriliyor…
              </p>
            )}
            {isbnError && (
              <p role="alert" className="border-l-4 border-[var(--mag-cover-bg)] bg-[var(--mag-pk-bg)] px-3 py-2 text-xs font-bold text-[var(--mag-pk-ink)]">
                {isbnError}
              </p>
            )}
            {isbnResult && !isbnResult.found && (
              <div className="space-y-2 border-2 border-[var(--mag-border)] bg-bg p-3">
                <p className="text-sm font-extrabold">ISBN {isbnResult.isbn} katalogda bulunamadı.</p>
                <p className="text-xs text-muted">Seri adını yazarak aramayı deneyebilirsin.</p>
              </div>
            )}
            {isbnResult?.found && isbnResult.volume && (
              <div className="space-y-2.5 border-2 border-[var(--mag-border)] bg-bg p-3">
                {isbnResult.status?.owned && (
                  <p className="border-2 border-[#15152b] bg-[var(--mag-yellow)] px-2.5 py-1.5 text-xs font-extrabold text-[#15152b]">
                    ✓ Bu cilt kitaplığında zaten var!
                  </p>
                )}
                <div>
                  <p className="font-mono text-[11px] font-bold text-muted">
                    ISBN {isbnResult.isbn} · {isbnResult.volume.publisher}
                  </p>
                  <Link
                    href={`/manga/${isbnResult.volume.slug}`}
                    onClick={onClose}
                    className="mt-0.5 block font-display text-base leading-snug hover:underline"
                  >
                    {volumeName(isbnResult.volume.seriesTitle, isbnResult.volume.number, isbnResult.volume.label)}
                  </Link>
                  {isbnResult.volume.price !== null ? (
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      <span className="mag-price text-xl text-price">{formatPrice(isbnResult.volume.price)}</span>
                      {isbnResult.volume.store && <span className="text-xs font-bold text-muted">{isbnResult.volume.store}</span>}
                      {(isbnResult.volume.realDropPct ?? 0) >= 5 && (
                        <span className="mag-badge mag-badge-drop">-%{isbnResult.volume.realDropPct}</span>
                      )}
                    </div>
                  ) : (
                    <p className="mt-1 text-xs font-bold text-muted">
                      {isbnResult.volume.oop ? "Baskısı tükenmiş olabilir — stokta yok" : "Şu an stokta yok"}
                    </p>
                  )}
                </div>
                <div className="flex gap-2">
                  <Link href={`/manga/${isbnResult.volume.slug}`} onClick={onClose} className="btn-primary flex-1 py-2 text-xs">
                    Cilt sayfası →
                  </Link>
                  <Link href={`/tara?isbn=${isbnResult.isbn}`} onClick={onClose} className="glass-btn flex-1 py-2 text-xs">
                    Tüm mağazalar
                  </Link>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Canlı öneriler */}
        {!isbnDigits && trimmed.length >= 2 && (
          <ul className="divide-y divide-line border-2 border-[var(--mag-border)] bg-bg">
            {rows.map((r) => (
              <li key={r.key}>
                <Link
                  href={r.href}
                  onClick={() => {
                    setRecent(pushRecent(trimmed));
                    onClose();
                  }}
                  className="flex min-h-12 items-center justify-between gap-3 px-3 py-2.5 text-sm active:bg-black/8 dark:active:bg-white/10"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-bold">{r.title}</span>
                    <span className="block truncate text-xs text-muted">{r.sub}</span>
                  </span>
                  {r.price && <span className="shrink-0 font-display text-sm text-price">{r.price}</span>}
                </Link>
              </li>
            ))}
            <li>
              <button
                type="button"
                onClick={() => go(trimmed)}
                className="flex min-h-12 w-full cursor-pointer items-center gap-2 px-3 py-2.5 text-left text-sm font-extrabold text-accent2"
              >
                <Icon d={I.search} className="size-4 shrink-0" sw={2.5} />
                <span className="min-w-0 truncate">“{trimmed}” için tüm sonuçlar</span>
                <span aria-hidden className="ml-auto">→</span>
              </button>
            </li>
          </ul>
        )}

        {/* Boş durum: son aramalar + kısayollar */}
        {showIdle && (
          <div className="space-y-5">
            {recent.length > 0 && (
              <section>
                <div className="mb-1.5 flex items-center justify-between">
                  <h2 className="text-xs font-extrabold tracking-wide text-muted uppercase">Son aramalar</h2>
                  <button
                    type="button"
                    onClick={() => {
                      try {
                        localStorage.removeItem(RECENT_KEY);
                      } catch {}
                      setRecent([]);
                    }}
                    className="cursor-pointer text-xs font-bold text-muted underline"
                  >
                    Temizle
                  </button>
                </div>
                <ul className="divide-y divide-line border-2 border-[var(--mag-border)] bg-bg">
                  {recent.map((term) => (
                    <li key={term} className="flex items-center">
                      <button
                        type="button"
                        onClick={() => go(term)}
                        className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2.5 px-3 text-left text-sm font-bold"
                      >
                        <Icon d={I.clock} className="size-4 shrink-0 text-muted" sw={2.2} />
                        <span className="truncate">{term}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setQ(term);
                          inputRef.current?.focus();
                        }}
                        aria-label={`"${term}" aramasını düzenle`}
                        className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center text-muted"
                      >
                        <Icon d={I.arrowUpLeft} className="size-4" sw={2.2} />
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <Link
              href="/tara?kamera=1"
              onClick={onClose}
              className="flex min-h-16 items-center gap-3 border-[2.5px] border-[var(--mag-border)] bg-[var(--mag-gn-bg)] px-3 py-3 text-[var(--mag-gn-ink)] shadow-[3px_3px_0_var(--mag-border)] active:translate-x-px active:translate-y-px active:shadow-none"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center border-2 border-[var(--mag-border)] bg-[var(--c-card-solid)] text-ink">
                <Icon d={I.scan} className="size-6" sw={2} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-extrabold leading-tight">Barkod / Karekod Tarat</span>
                <span className="block text-xs opacity-80">Kitapçıdayken arka kapağı okut, en ucuz fiyatı anında gör</span>
              </span>
              <span aria-hidden className="text-lg font-extrabold">›</span>
            </Link>

            <section>
              <h2 className="mb-1.5 text-xs font-extrabold tracking-wide text-muted uppercase">Hızlı erişim</h2>
              <div className="flex flex-wrap gap-2">
                {[
                  { href: "/ara?dip=1", label: "Gerçek indirimler" },
                  { href: "/ara?sirala=yeni", label: "En yeniler" },
                  { href: "/takvim", label: "Bu ay çıkanlar" },
                  { href: "/kesfet", label: "Bütçeye göre keşfet" },
                  { href: "/tur", label: "Türler" },
                ].map((c) => (
                  <Link key={c.href} href={c.href} onClick={onClose} className="glass-btn min-h-10 px-3 py-1.5 text-xs">
                    {c.label}
                  </Link>
                ))}
              </div>
            </section>

            <p className="text-xs text-muted">
              İpucu: 13 haneli ISBN numarasını doğrudan yazarsan cildi fiyatıyla birlikte bulurum.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Menü çekmecesi                                                       */
/* ------------------------------------------------------------------ */

function MenuSheet({
  here,
  user,
  showSecondhand,
  onClose,
}: {
  here: string;
  user: MobileUser;
  showSecondhand: boolean;
  onClose: () => void;
}) {
  const tiles = [
    { href: "/kesfet", label: "Keşfet", icon: I.compass },
    { href: "/takvim", label: "Takvim", icon: I.calendar },
    { href: "/haberler", label: "Haberler", icon: I.news },
    { href: "/fuar-takvimi", label: "Fuar Takvimi", icon: I.calendar },
    { href: "/anime-fuarlari", label: "Anime Fuarları", icon: I.tent },
    { href: "/yayinevi", label: "Yayınevleri", icon: I.publisher },
    { href: "/tur", label: "Türler", icon: I.genre },
    { href: "/ara?dip=1", label: "İndirimler", icon: I.tag },
    ...(showSecondhand ? [{ href: "/ikinci-el", label: "İkinci El", icon: I.bag }] : []),
  ];
  const accountLinks = [
    { href: "/kitapligim/alarmlar", label: "Fiyat alarmlarım", icon: I.bell },
    { href: "/kitapligim/takip", label: "Takip ettiklerim", icon: I.users },
    { href: "/hesap", label: "Profil ayarları", icon: I.gear },
    ...(user?.role === "admin" ? [{ href: "/yonetim", label: "Yönetim paneli", icon: I.shield }] : []),
  ];
  const assistantActive = here.startsWith("/oneri-asistani") || here.startsWith("/oneri-botu");

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-xl leading-none">Menü</h2>
        <ThemeToggle onCover={false} />
      </div>

      {/* Öne çıkan: Öneri Asistanı */}
      <Link
        href="/oneri-asistani"
        onClick={onClose}
        aria-current={assistantActive ? "page" : undefined}
        className="flex items-center gap-3 border-[2.5px] border-[var(--mag-border)] bg-[var(--mag-yellow)] px-3 py-3 text-[#15152b] shadow-[3px_3px_0_var(--mag-border)] active:translate-x-px active:translate-y-px active:shadow-none"
      >
        <span className="relative flex h-11 w-11 shrink-0 items-center justify-center border-2 border-[#15152b] bg-white">
          <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d={I.chat} />
            <path d="M12 7.5l.9 2.2 2.2.9-2.2.9-.9 2.2-.9-2.2-2.2-.9 2.2-.9z" fill="currentColor" stroke="none" />
          </svg>
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 text-sm font-extrabold leading-tight">
            Öneri Asistanı
            <span className="border border-[#15152b] bg-[#15152b] px-1 text-[9px] font-black leading-[1.3] text-[var(--mag-yellow)]">AI</span>
          </span>
          <span className="block text-xs font-semibold opacity-80">Zevkine ve bütçene göre sıradaki mangayı bul</span>
        </span>
        <span aria-hidden className="text-lg font-extrabold">›</span>
      </Link>

      {/* Bölümler */}
      <nav aria-label="Bölümler" className="grid grid-cols-3 gap-2">
        {tiles.map((t) => {
          const path = t.href.split("?")[0];
          const active = !t.href.includes("?") && here.startsWith(path);
          return (
            <Link
              key={t.href}
              href={t.href}
              onClick={onClose}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-[4.5rem] flex-col items-center justify-center gap-1.5 border-2 px-1 py-2 text-center transition-colors ${
                active
                  ? "border-accent bg-accent text-on-accent"
                  : "border-[var(--mag-border)] bg-bg active:bg-[var(--mag-yl-bg)]"
              }`}
            >
              <Icon d={t.icon} className="size-[22px]" sw={2} />
              <span className="text-xs leading-tight font-extrabold">{t.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Hesap */}
      <section className="border-t-2 border-[var(--mag-border)] pt-3">
        {user ? (
          <>
            <p className="mb-2 truncate text-xs text-muted">
              <span className="font-extrabold text-ink">{user.handle ? `@${user.handle}` : "Hesabım"}</span>
              {" · "}
              {user.email}
            </p>
            <ul className="divide-y divide-line border-2 border-[var(--mag-border)] bg-bg">
              {accountLinks.map((a) => (
                <li key={a.href}>
                  <Link
                    href={a.href}
                    onClick={onClose}
                    aria-current={here.startsWith(a.href) ? "page" : undefined}
                    className="flex min-h-12 items-center gap-3 px-3 text-sm font-bold active:bg-[var(--mag-yl-bg)] aria-[current=page]:text-accent2"
                  >
                    <Icon d={a.icon} className="size-5 shrink-0 text-accent2" sw={2} />
                    <span className="flex-1">{a.label}</span>
                    <span aria-hidden className="opacity-60">›</span>
                  </Link>
                </li>
              ))}
              <li>
                <form action={logout}>
                  <button type="submit" className="flex min-h-12 w-full cursor-pointer items-center gap-3 px-3 text-left text-sm font-bold text-[var(--c-drop)]">
                    <Icon d={I.logout} className="size-5 shrink-0" sw={2} />
                    Çıkış yap
                  </button>
                </form>
              </li>
            </ul>
          </>
        ) : (
          <div className="space-y-2.5">
            <p className="text-xs text-muted">
              Kitaplığını oluştur, fiyat düşünce haber al, koleksiyonerleri takip et.
            </p>
            <div className="flex gap-2">
              <Link href="/giris" onClick={onClose} className="btn-primary flex-1 py-2.5 text-sm">
                Giriş yap
              </Link>
              <Link href="/kayit" onClick={onClose} className="glass-btn flex-1 justify-center py-2.5 text-sm">
                Ücretsiz kayıt ol
              </Link>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Alt bar                                                              */
/* ------------------------------------------------------------------ */

type Tab = { key: string; href: string; label: string; icon: string; active: boolean };

function Bar({ here, user, showSecondhand }: { here: string; user: MobileUser; showSecondhand: boolean }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [hidden, setHidden] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const overlayOpen = menuOpen || searchOpen;

  // Sayfa değişince her şeyi kapat ve barı geri getir
  useEffect(() => {
    setMenuOpen(false);
    setSearchOpen(false);
    setHidden(false);
  }, [here]);

  // Esc ile kapat
  useEffect(() => {
    if (!overlayOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
        setSearchOpen(false);
      }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [overlayOpen]);

  // Açık çekmece / arama varken arka sayfa kaymasın
  useEffect(() => {
    if (!overlayOpen) return;
    const el = document.documentElement;
    const prev = el.style.overflow;
    el.style.overflow = "hidden";
    return () => {
      el.style.overflow = prev;
    };
  }, [overlayOpen]);

  // Aşağı kaydırırken gizle, yukarı kaydırınca göster; sayfadaki bir alana yazarken (klavye açık) gizle
  useEffect(() => {
    let lastY = scrollY;
    let typing = false;
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const y = scrollY;
        const dy = y - lastY;
        if (Math.abs(dy) < 6) return;
        const nearBottom = innerHeight + y >= document.documentElement.scrollHeight - 24;
        setHidden(typing || (dy > 0 && y > 140 && !nearBottom));
        lastY = y;
      });
    };
    const isField = (t: EventTarget | null) =>
      t instanceof HTMLElement &&
      (t.isContentEditable ||
        t instanceof HTMLTextAreaElement ||
        t instanceof HTMLSelectElement ||
        (t instanceof HTMLInputElement && !["checkbox", "radio", "button", "submit", "range", "file", "color"].includes(t.type)));
    const onFocusIn = (e: FocusEvent) => {
      if (!isField(e.target) || (e.target as HTMLElement).closest("[data-mobile-chrome]")) return;
      typing = true;
      setHidden(true);
    };
    const onFocusOut = (e: FocusEvent) => {
      if (!isField(e.target)) return;
      typing = false;
      setHidden(false);
    };
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("focusin", onFocusIn);
    addEventListener("focusout", onFocusOut);
    return () => {
      removeEventListener("scroll", onScroll);
      removeEventListener("focusin", onFocusIn);
      removeEventListener("focusout", onFocusOut);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  const openSearch = () => {
    setMenuOpen(false);
    // iOS klavyesi yalnızca dokunma anında, eşzamanlı focus ile açılır
    const input = searchInputRef.current;
    if (input) {
      input.closest("[inert]")?.removeAttribute("inert");
      input.focus({ preventScroll: true });
    }
    setSearchOpen(true);
  };

  const closeSearch = useCallback(() => {
    searchInputRef.current?.blur();
    setSearchOpen(false);
  }, []);

  const isSeries =
    here === "/manga" || here.startsWith("/manga/") || here.startsWith("/seri/") || here === "/tur" || here.startsWith("/tur/");
  const isShelf = here.startsWith("/kitapligim") || here === "/giris" || here === "/kayit";
  const isSearch = here.startsWith("/ara") || here.startsWith("/tara");
  const isMenuPage = !!here && here !== "/" && !isSeries && !isShelf && !isSearch;

  const left: Tab[] = [
    { key: "home", href: "/", label: "Ana Sayfa", icon: I.home, active: here === "/" },
    { key: "series", href: "/manga", label: "Seriler", icon: I.series, active: isSeries },
  ];
  const right: Tab[] = [
    {
      key: "shelf",
      href: user ? "/kitapligim" : "/giris?don=%2Fkitapligim",
      label: "Kitaplığım",
      icon: I.shelf,
      active: isShelf,
    },
  ];

  const renderTab = (t: Tab) => {
    const on = t.active && !overlayOpen;
    return (
      <Link
        key={t.key}
        href={t.href}
        aria-current={on ? "page" : undefined}
        onClick={(e) => {
          setMenuOpen(false);
          // Zaten bu sayfadaysan: en üste kaydır (iOS / Android sekme alışkanlığı)
          if (t.href === here) {
            e.preventDefault();
            scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
          }
        }}
        className={`relative flex h-full flex-col items-center justify-center gap-1 transition-colors active:scale-95 ${
          on ? "text-accent2" : "text-muted"
        }`}
      >
        {on && <span aria-hidden className="absolute inset-x-3 top-0 h-[3px] bg-[var(--c-accent2)]" />}
        <span className="relative">
          <Icon d={t.icon} sw={on ? 2.5 : 2.1} />
          {t.key === "shelf" && user && (
            <span aria-hidden className="absolute -top-0.5 -right-1 h-2 w-2 border border-[var(--c-card-solid)] bg-[var(--c-drop)]" />
          )}
        </span>
        <span className={`text-[11px] leading-none whitespace-nowrap ${on ? "font-extrabold" : "font-bold"}`}>{t.label}</span>
      </Link>
    );
  };

  const menuOn = menuOpen || (isMenuPage && !overlayOpen);

  return (
    <div data-mobile-chrome className="md:hidden">
      <SearchOverlay open={searchOpen} inputRef={searchInputRef} onClose={closeSearch} />

      {/* Menü çekmecesi: barın hemen üstünde, alttan kayarak açılır */}
      <div
        className={`fixed inset-0 z-[48] bg-black/55 transition-opacity duration-200 ${menuOpen ? "opacity-100" : "pointer-events-none opacity-0"}`}
        onClick={() => setMenuOpen(false)}
        aria-hidden
      />
      <div
        id="mobil-menu"
        role="dialog"
        aria-modal="true"
        aria-label="Menü"
        aria-hidden={!menuOpen}
        inert={!menuOpen}
        className={`fixed inset-x-0 bottom-[calc(3.75rem+env(safe-area-inset-bottom))] z-[49] max-h-[78dvh] overflow-y-auto overscroll-contain border-t-[3px] border-[var(--mag-border)] bg-[var(--c-card-solid)] px-4 pt-2 pb-5 text-ink transition-[transform,opacity] duration-200 ease-out ${
          menuOpen ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-6 opacity-0"
        }`}
      >
        <span aria-hidden className="mx-auto mb-3 block h-1 w-10 bg-[var(--mag-border)] opacity-40" />
        <MenuSheet here={here} user={user} showSecondhand={showSecondhand} onClose={() => setMenuOpen(false)} />
      </div>

      {/* 5'li alt bar: [Ana Sayfa] [Seriler] [● Ara] [Kitaplığım] [Menü] */}
      <nav
        aria-label="Mobil alt menü"
        className={`fixed inset-x-0 bottom-0 z-50 border-t-[3px] border-[var(--mag-border)] bg-[var(--c-card-solid)] pb-[env(safe-area-inset-bottom)] text-ink transition-transform duration-200 ease-out ${
          hidden && !overlayOpen ? "translate-y-[calc(100%+1.5rem)]" : "translate-y-0"
        }`}
      >
        <div className="grid h-[3.75rem] grid-cols-5">
          {left.map(renderTab)}

          {/* Orta: Ara */}
          <button
            type="button"
            onClick={openSearch}
            aria-label="Ara: seri, cilt, ISBN veya barkod"
            aria-haspopup="dialog"
            aria-expanded={searchOpen}
            className={`group relative flex h-full cursor-pointer flex-col items-center justify-center gap-1 ${
              isSearch && !overlayOpen ? "text-accent2" : "text-ink"
            }`}
          >
            <span className="mob-fab-glow absolute -top-5 left-1/2 z-10 flex h-[3.25rem] w-[3.25rem] -translate-x-1/2 items-center justify-center transition-transform group-active:scale-90">
              <Icon d={I.search} className="size-6" sw={2.6} />
            </span>
            {/* Diğer sekmelerdeki ikon yüksekliği kadar boşluk: "Ara" etiketi aynı satıra hizalanır */}
            <span aria-hidden className="block size-[22px]" />
            <span className="text-[11px] leading-none whitespace-nowrap font-extrabold">Ara</span>
          </button>

          {right.map(renderTab)}

          {/* Menü */}
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label={menuOpen ? "Menüyü kapat" : "Menüyü aç"}
            aria-haspopup="dialog"
            aria-expanded={menuOpen}
            aria-controls="mobil-menu"
            className={`relative flex h-full cursor-pointer flex-col items-center justify-center gap-1 transition-colors active:scale-95 ${
              menuOn ? "text-accent2" : "text-muted"
            }`}
          >
            {menuOn && <span aria-hidden className="absolute inset-x-3 top-0 h-[3px] bg-[var(--c-accent2)]" />}
            <Icon d={menuOpen ? I.close : I.menu} sw={menuOn ? 2.5 : 2.2} />
            <span className={`text-[11px] leading-none whitespace-nowrap ${menuOn ? "font-extrabold" : "font-bold"}`}>Menü</span>
          </button>
        </div>
      </nav>
    </div>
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
