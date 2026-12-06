"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { logout } from "@/app/hesap-islemleri";
import type { SearchSuggestion } from "@/db/queries";
import { cleanIsbn13, formatPrice, volumeName } from "@/lib/text";

type MobileUser = { email: string; handle: string | null; role: string } | null;
type Sheet = "menu" | "search" | "account" | null;
type SearchMode = "options" | "normal" | "isbn";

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

/** En sağdaki üç çizgi (Menü) tuşunun açtığı bölüm listesi. */
const MENU_ITEMS = [
  { href: "/", label: "Ana Sayfa", sub: "En yeni mangalar ve gerçek indirimler", icon: "M3 11 12 4l9 7v9h-6v-6H9v6H3z" },
  { href: "/yayinevi", label: "Yayınevleri", sub: "Tüm yayınevleri ve vitrinleri", icon: "M4 19h16M6 19V7l6-3 6 3v12M10 11h4M10 15h4" },
  { href: "/haberler", label: "Haberler", sub: "Güncel Türkçe manga gelişmeleri", icon: "M5 5h14v14H5zM8 9h8M8 13h8M8 16h5" },
  { href: "/takvim", label: "Takvim", sub: "Aylık çıkışlar ve ön siparişler", icon: "M4 7h16v13H4zM8 3v4M16 3v4M4 11h16" },
  { href: "/kesfet", label: "Keşfet", sub: "Bütçeye ve türe göre manga bul", icon: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm3.8 6.2-2.1 5.5-5.5 2.1 2.1-5.5 5.5-2.1z" },
] as const;

const ACCOUNT_ITEMS = [
  { href: "/kitapligim", label: "Kitaplığım", sub: "Özel kitaplığın ve not defterlerin", icon: "M5 4h3v16H5zM10 4h3v16h-3zM15.5 5l3-.8 3.5 15-3 .8z" },
  { href: "/kitapligim/alarmlar", label: "Alarmlarım", sub: "Fiyat ve stok bildirimlerin", icon: "M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0" },
  { href: "/kitapligim/takip", label: "Takip Ettiklerim", sub: "Takip ettiğin kitaplıklar ve seriler", icon: "M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 7a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm14 14v-2a4 4 0 0 0-3-3.87" },
  { href: "/hesap", label: "Profil Ayarları", sub: "Kullanıcı adı, paylaşım ve güvenlik", icon: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm7.4-1.8 1.6 1.2-1.8 3.1-1.9-.6a7.3 7.3 0 0 1-1.6.9l-.3 2H11.6l-.3-2a7.3 7.3 0 0 1-1.6-.9l-1.9.6-1.8-3.1 1.6-1.2a6.4 6.4 0 0 1 0-1.8L6 10.2l1.8-3.1 1.9.6a7.3 7.3 0 0 1 1.6-.9l.3-2h3.8l.3 2a7.3 7.3 0 0 1 1.6.9l1.9-.6 1.8 3.1-1.6 1.2a6.4 6.4 0 0 1 0 1.8z" },
] as const;

function MobileSearchSheet({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [mode, setMode] = useState<SearchMode>("options");

  // Normal arama durumu
  const [q, setQ] = useState("");
  const [data, setData] = useState<SearchSuggestion | null>(null);
  const normalInputRef = useRef<HTMLInputElement>(null);

  // ISBN ile aratma durumu
  const [isbnInput, setIsbnInput] = useState("");
  const [isbnLoading, setIsbnLoading] = useState(false);
  const [isbnError, setIsbnError] = useState<string | null>(null);
  const [isbnResult, setIsbnResult] = useState<IsbnLookupResult | null>(null);
  const isbnInputRef = useRef<HTMLInputElement>(null);
  const lastQueriedIsbnRef = useRef("");

  useEffect(() => {
    if (mode === "normal") {
      const t = setTimeout(() => normalInputRef.current?.focus(), 60);
      return () => clearTimeout(t);
    }
    if (mode === "isbn") {
      const t = setTimeout(() => isbnInputRef.current?.focus(), 60);
      return () => clearTimeout(t);
    }
  }, [mode]);

  useEffect(() => {
    if (mode !== "normal") return;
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
  }, [q, mode]);

  const lookupIsbn = useCallback(async (raw: string) => {
    const clean = cleanIsbn13(raw);
    if (!clean) {
      setIsbnResult(null);
      setIsbnError("Geçerli bir ISBN-13 gir (978 veya 979 ile başlayan 13 hane).");
      return;
    }
    lastQueriedIsbnRef.current = clean;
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
      if (!body?.found || !body.volume) {
        setIsbnResult({ isbn: clean, found: false });
        return;
      }
      setIsbnResult(body);
    } catch {
      setIsbnError("Bağlantı kurulamadı. Lütfen tekrar dene.");
    } finally {
      setIsbnLoading(false);
    }
  }, []);

  const handleIsbnChange = (value: string) => {
    setIsbnInput(value);
    setIsbnError(null);
    const digits = value.replace(/\D/g, "");
    if (digits.length === 13) {
      const valid = cleanIsbn13(digits);
      if (valid && valid !== lastQueriedIsbnRef.current) {
        void lookupIsbn(valid);
      }
    } else {
      lastQueriedIsbnRef.current = "";
    }
  };

  const rows = useMemo<{ key: string; href: string; title: string; sub: string; price?: string }[]>(() => {
    if (!data) return [];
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
  }, [data]);

  const isbnDigits = isbnInput.replace(/\D/g, "");

  // 1) İlk açılış: 3 arama seçeneği (Normal Ara, ISBN ile Arat, Karekod / Barkod Tarat)
  if (mode === "options") {
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between px-0.5">
          <div>
            <h2 className="font-display text-lg leading-tight">Arama Seçenekleri</h2>
            <p className="text-xs text-muted">Nasıl aramak istediğini seç</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Kapat" className="glass-btn h-10 w-10 p-0 text-sm">
            ✕
          </button>
        </div>

        <div className="space-y-2">
          {/* Normal arama */}
          <button
            type="button"
            onClick={() => setMode("normal")}
            className="flex min-h-14 w-full cursor-pointer items-center gap-3 border-2 border-[var(--mag-border)] bg-bg px-3 py-2.5 text-left transition-colors hover:bg-[var(--mag-yl-bg)] active:scale-[0.99]"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center border-2 border-[var(--mag-border)] bg-[var(--mag-yl-bg)] text-[var(--mag-yl-ink)]">
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <circle cx="10.5" cy="10.5" r="6.5" />
                <path d="m15.5 15.5 5 5" />
              </svg>
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-extrabold leading-tight">Normal Ara</span>
              <span className="block text-xs text-muted">Seri, cilt, yazar veya yayınevi ara</span>
            </span>
            <span aria-hidden className="text-base font-extrabold opacity-70">›</span>
          </button>

          {/* ISBN ile arat */}
          <button
            type="button"
            onClick={() => setMode("isbn")}
            className="flex min-h-14 w-full cursor-pointer items-center gap-3 border-2 border-[var(--mag-border)] bg-bg px-3 py-2.5 text-left transition-colors hover:bg-[var(--mag-bu-bg)] active:scale-[0.99]"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center border-2 border-[var(--mag-border)] bg-[var(--mag-bu-bg)] text-[var(--mag-bu-ink)]">
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
                <path d="M3 5v14M7 5v14M10 5v10M13 5v14M17 5v10M21 5v14M10 19h7" />
              </svg>
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-extrabold leading-tight">ISBN ile Arat</span>
              <span className="block text-xs text-muted">13 haneli ISBN kodunu yazarak fiyat ve stok sorgula</span>
            </span>
            <span aria-hidden className="text-base font-extrabold opacity-70">›</span>
          </button>

          {/* Karekod / Barkod tarat */}
          <Link
            href="/tara?kamera=1"
            onClick={onClose}
            className="flex min-h-14 w-full items-center gap-3 border-2 border-[var(--mag-border)] bg-bg px-3 py-2.5 text-left transition-colors hover:bg-[var(--mag-gn-bg)] active:scale-[0.99]"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center border-2 border-[var(--mag-border)] bg-[var(--mag-gn-bg)] text-[var(--mag-gn-ink)]">
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3" />
                <rect x="7.5" y="7.5" width="3.5" height="3.5" />
                <rect x="13" y="7.5" width="3.5" height="3.5" />
                <rect x="7.5" y="13" width="3.5" height="3.5" />
                <path d="M13 13h3.5v3.5" />
              </svg>
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-extrabold leading-tight">Karekod / Barkod Tarat</span>
              <span className="block text-xs text-muted">Kamerayla arka kapak barkodu veya karekod okut</span>
            </span>
            <span aria-hidden className="text-base font-extrabold opacity-70">›</span>
          </Link>
        </div>

        <div className="flex flex-wrap gap-2 border-t-2 border-[var(--mag-border)] pt-2.5">
          <Link href="/ara?dip=1" onClick={onClose} className="glass-btn min-h-9 px-3 py-1.5 text-xs">
            Gerçek indirimler
          </Link>
          <Link href="/ara?sirala=yeni" onClick={onClose} className="glass-btn min-h-9 px-3 py-1.5 text-xs">
            En yeniler
          </Link>
          <Link href="/kesfet" onClick={onClose} className="glass-btn min-h-9 px-3 py-1.5 text-xs">
            Keşfet
          </Link>
        </div>
      </div>
    );
  }

  // 2) Alt modlar arasında hızlı geçiş çubuğu
  const modeBar = (
    <div className="grid grid-cols-3 gap-1.5">
      <button
        type="button"
        onClick={() => setMode("normal")}
        className={`flex min-h-9 cursor-pointer items-center justify-center border-2 px-2 text-xs font-extrabold transition-colors ${
          mode === "normal"
            ? "border-accent bg-accent text-on-accent"
            : "border-[var(--mag-border)] bg-bg text-ink hover:bg-[var(--mag-yl-bg)]"
        }`}
      >
        Normal Ara
      </button>
      <button
        type="button"
        onClick={() => setMode("isbn")}
        className={`flex min-h-9 cursor-pointer items-center justify-center border-2 px-2 text-xs font-extrabold transition-colors ${
          mode === "isbn"
            ? "border-accent bg-accent text-on-accent"
            : "border-[var(--mag-border)] bg-bg text-ink hover:bg-[var(--mag-bu-bg)]"
        }`}
      >
        ISBN ile Arat
      </button>
      <Link
        href="/tara?kamera=1"
        onClick={onClose}
        className="flex min-h-9 items-center justify-center border-2 border-[var(--mag-border)] bg-bg px-2 text-xs font-extrabold text-ink transition-colors hover:bg-[var(--mag-gn-bg)]"
      >
        Karekod Tarat
      </Link>
    </div>
  );

  // 3) Normal arama ekranı
  if (mode === "normal") {
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMode("options")}
              aria-label="Arama seçeneklerine dön"
              className="glass-btn h-9 w-9 p-0 text-sm"
            >
              ←
            </button>
            <h2 className="font-display text-lg">Normal Ara</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Kapat" className="glass-btn h-9 w-9 p-0 text-sm">
            ✕
          </button>
        </div>

        {modeBar}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onClose();
            router.push(q.trim() ? `/ara?q=${encodeURIComponent(q.trim())}` : "/ara");
          }}
          className="mag-sf"
        >
          <input
            ref={normalInputRef}
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Seri, cilt, yazar veya yayınevi"
            style={{ height: 46, fontSize: 16, padding: "0 12px" }}
          />
          <button type="submit" style={{ padding: "0 18px", fontSize: 14 }}>
            Ara
          </button>
        </form>

        {rows.length > 0 ? (
          <ul className="max-h-60 divide-y divide-line overflow-y-auto pr-1">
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
          <div className="flex flex-wrap gap-2 pt-0.5">
            <Link href="/ara?dip=1" onClick={onClose} className="glass-btn min-h-9 px-3 py-1.5 text-xs">
              Gerçek indirimler
            </Link>
            <Link href="/ara?sirala=yeni" onClick={onClose} className="glass-btn min-h-9 px-3 py-1.5 text-xs">
              En yeniler
            </Link>
            <Link href="/kesfet" onClick={onClose} className="glass-btn min-h-9 px-3 py-1.5 text-xs">
              Fiyata göre keşfet
            </Link>
          </div>
        )}
      </div>
    );
  }

  // 4) ISBN ile aratma ekranı
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMode("options")}
            aria-label="Arama seçeneklerine dön"
            className="glass-btn h-9 w-9 p-0 text-sm"
          >
            ←
          </button>
          <h2 className="font-display text-lg">ISBN ile Arat</h2>
        </div>
        <button type="button" onClick={onClose} aria-label="Kapat" className="glass-btn h-9 w-9 p-0 text-sm">
          ✕
        </button>
      </div>

      {modeBar}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void lookupIsbn(isbnInput);
        }}
        className="mag-sf"
      >
        <input
          ref={isbnInputRef}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          maxLength={20}
          value={isbnInput}
          onChange={(e) => handleIsbnChange(e.target.value)}
          placeholder="ISBN-13 (ör. 978605...)"
          aria-label="ISBN-13 numarası"
          style={{ height: 46, fontSize: 16, padding: "0 12px" }}
        />
        <button type="submit" disabled={isbnLoading} style={{ padding: "0 16px", fontSize: 14 }}>
          {isbnLoading ? "…" : "Sorgula"}
        </button>
      </form>

      {!isbnResult && !isbnError && !isbnLoading && (
        <p className="text-xs text-muted">
          Arka kapaktaki barkodun altındaki 13 haneli kodu gir ({isbnDigits.length}/13 hane).
        </p>
      )}

      {isbnLoading && (
        <div className="border-2 border-[var(--mag-border)] bg-bg px-3 py-2.5 text-xs font-bold text-muted" aria-live="polite">
          ISBN sorgulanıyor, güncel mağaza fiyatları getiriliyor…
        </div>
      )}

      {isbnError && (
        <p role="alert" className="border-l-4 border-[var(--mag-cover-bg)] bg-[var(--mag-pk-bg)] px-3 py-2 text-xs font-bold text-[var(--mag-pk-ink)]">
          {isbnError}
        </p>
      )}

      {isbnResult && !isbnResult.found && (
        <div className="space-y-2.5 border-2 border-[var(--mag-border)] bg-bg p-3">
          <p className="text-sm font-extrabold">ISBN {isbnResult.isbn} katalogda bulunamadı.</p>
          <p className="text-xs text-muted">Seri adını normal aramayla aramayı deneyebilirsin.</p>
          <div className="flex gap-2">
            <button type="button" onClick={() => setMode("normal")} className="btn-primary flex-1 py-2 text-xs">
              Normal aramaya geç
            </button>
            <Link href="/tara" onClick={onClose} className="glass-btn flex-1 py-2 text-xs">
              Tarayıcı sayfası
            </Link>
          </div>
        </div>
      )}

      {isbnResult?.found && isbnResult.volume && (
        <div className="space-y-2.5 border-2 border-[var(--mag-border)] bg-bg p-3" aria-live="polite">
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
                {isbnResult.volume.store && (
                  <span className="text-xs font-bold text-muted">{isbnResult.volume.store}</span>
                )}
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
  );
}

function Bar({ here, user, showSecondhand }: { here: string; user: MobileUser; showSecondhand: boolean }) {
  const [sheet, setSheet] = useState<Sheet>(null);

  useEffect(() => {
    setSheet(null);
  }, [here]);

  useEffect(() => {
    if (!sheet) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSheet(null);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [sheet]);

  const toggle = (s: Sheet) => setSheet((cur) => (cur === s ? null : s));

  const isSeries = here === "/manga" || here.startsWith("/seri/") || here.startsWith("/manga/");
  const isAssistant = here.startsWith("/oneri-asistani") || here.startsWith("/oneri-botu");
  const isSearch = here.startsWith("/ara") || here.startsWith("/tara");
  const isAccount =
    here.startsWith("/kitapligim") || here.startsWith("/hesap") || here === "/giris" || here === "/kayit";
  const isMenuPage =
    here === "/" ||
    here.startsWith("/yayinevi") ||
    here.startsWith("/haberler") ||
    here.startsWith("/takvim") ||
    here.startsWith("/kesfet") ||
    here.startsWith("/ikinci-el");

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
          aria-label={sheet === "menu" ? "Menü" : sheet === "search" ? "Arama seçenekleri" : "Hesabım"}
          className="mag-panel-hard fixed inset-x-3 bottom-[calc(5.45rem+env(safe-area-inset-bottom))] z-50 max-h-[76dvh] overflow-y-auto p-4 text-ink md:hidden"
        >
          {sheet === "search" && <MobileSearchSheet onClose={() => setSheet(null)} />}

          {sheet === "account" && (
            <div className="space-y-2">
              <div className="flex items-center justify-between border-b-2 border-[var(--mag-border)] pb-2.5">
                <div className="min-w-0">
                  <h2 className="font-display text-lg">Hesabım</h2>
                  {user && (
                    <p className="truncate text-xs text-muted">
                      {user.handle ? `@${user.handle} · ` : ""}
                      {user.email}
                    </p>
                  )}
                </div>
                <button type="button" onClick={() => setSheet(null)} aria-label="Kapat" className="glass-btn h-10 w-10 p-0 text-xs">
                  ✕
                </button>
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

          {sheet === "menu" && (
            <div className="space-y-1.5">
              <div className="mb-2 flex items-center justify-between px-0.5">
                <span className="font-display text-lg">Menü</span>
                <button type="button" onClick={() => setSheet(null)} aria-label="Menüyü kapat" className="glass-btn h-10 w-10 p-0 text-xs">
                  ✕
                </button>
              </div>
              {MENU_ITEMS.map((item) => {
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

              {showSecondhand && (
                <Link
                  href="/ikinci-el"
                  onClick={() => setSheet(null)}
                  className={`flex min-h-12 items-center gap-3 border-2 px-3.5 py-2.5 transition-colors ${
                    here.startsWith("/ikinci-el")
                      ? "border-accent bg-accent text-on-accent"
                      : "border-[var(--mag-border)] bg-bg hover:bg-[var(--mag-yl-bg)]"
                  }`}
                >
                  <svg viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M6 7h12l-1 13H7L6 7zM9 7V5a3 3 0 0 1 6 0v2" />
                  </svg>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-extrabold leading-tight">İkinci El</span>
                    <span className={`block text-xs ${here.startsWith("/ikinci-el") ? "opacity-85" : "text-muted"}`}>
                      Koleksiyonerlerden ikinci el ciltler
                    </span>
                  </span>
                  <span aria-hidden className="text-sm font-bold opacity-70">›</span>
                </Link>
              )}

              <div className="grid grid-cols-2 gap-2 pt-2">
                <Link href="/ara?dip=1" onClick={() => setSheet(null)} className="glass-btn justify-center px-2 py-2 text-xs">
                  Gerçek İndirimler
                </Link>
                <Link href="/tara?kamera=1" onClick={() => setSheet(null)} className="glass-btn justify-center px-2 py-2 text-xs">
                  Karekod / ISBN Tara
                </Link>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Dergi 5'li Mobil Alt Bar:
          [1. Seriler] [2. Asistan] [3. ★ Ara (Orta)] [4. Hesabım] [5. ≡ Menü] */}
      <nav
        aria-label="Mobil alt menü"
        className="fixed inset-x-0 bottom-0 z-[45] border-t-[3px] border-[var(--mag-border)] bg-[var(--c-card-solid)] text-ink md:hidden"
      >
        <div className="grid grid-cols-5 items-end px-1 pt-1 pb-[calc(.35rem+env(safe-area-inset-bottom))]">
          {/* 1. En sol: Seriler */}
          <Link
            href="/manga"
            aria-current={isSeries ? "page" : undefined}
            className={`relative flex min-h-12 flex-col items-center justify-end gap-1 pb-1.5 transition-colors ${
              isSeries && !sheet ? "font-extrabold text-accent2" : "text-muted hover:text-ink"
            }`}
          >
            {isSeries && !sheet && (
              <span aria-hidden className="absolute inset-x-3 -top-1 h-[3px] bg-[var(--c-accent2)]" />
            )}
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M5 4h3v16H5zM10 4h3v16h-3zM15.5 5l3-.8 3.5 15-3 .8z" />
            </svg>
            <span className="whitespace-nowrap text-[11px] font-bold leading-none">Seriler</span>
          </Link>

          {/* 2. Sol-orta: Asistan */}
          <Link
            href="/oneri-asistani"
            aria-current={isAssistant ? "page" : undefined}
            className={`relative flex min-h-12 flex-col items-center justify-end gap-1 pb-1.5 transition-colors ${
              isAssistant && !sheet ? "font-extrabold text-accent2" : "text-ink hover:text-accent2"
            }`}
          >
            {isAssistant && !sheet && (
              <span aria-hidden className="absolute inset-x-3 -top-1 h-[3px] bg-[var(--c-accent2)]" />
            )}
            <span className="relative inline-flex">
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M21 12a8 8 0 0 1-8 8H6l-3 2 1-4a8 8 0 1 1 17-6z" />
                <path d="M12 7.5l.9 2.2 2.2.9-2.2.9-.9 2.2-.9-2.2-2.2-.9 2.2-.9z" fill="currentColor" stroke="none" />
              </svg>
              <span className="absolute -right-3 -top-1 border border-[#15152b] bg-[var(--mag-yellow)] px-1 text-[8px] font-black leading-[1.2] text-[#15152b]">
                AI
              </span>
            </span>
            <span className="whitespace-nowrap text-[11px] font-bold leading-none">Asistan</span>
          </Link>

          {/* 3. EN ORTA: Arama (Normal Ara / ISBN ile Arat / Karekod Tarat seçenekleri) */}
          <button
            type="button"
            onClick={() => toggle("search")}
            aria-label={sheet === "search" ? "Arama seçeneklerini kapat" : "Arama seçeneklerini aç"}
            aria-expanded={sheet === "search"}
            className={`group flex min-h-12 cursor-pointer flex-col items-center justify-end gap-1 pb-1.5 transition-colors ${
              sheet === "search" || isSearch ? "font-extrabold text-accent2" : "text-ink"
            }`}
          >
            <span className="mob-fab-glow -mt-5 flex h-12 w-12 items-center justify-center transition-transform group-active:scale-95">
              {sheet === "search" ? (
                <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden>
                  <path d="M6 6l12 12M18 6 6 18" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <circle cx="10.5" cy="10.5" r="6.5" />
                  <path d="m15.5 15.5 5 5" />
                </svg>
              )}
            </span>
            <span className="whitespace-nowrap text-[11px] font-extrabold leading-none">Ara</span>
          </button>

          {/* 4. Sağ-orta: Hesabım */}
          <button
            type="button"
            onClick={() => toggle("account")}
            aria-label="Hesabım"
            aria-expanded={sheet === "account"}
            className={`relative flex min-h-12 cursor-pointer flex-col items-center justify-end gap-1 pb-1.5 transition-colors ${
              sheet === "account" || (isAccount && !sheet) ? "font-extrabold text-accent2" : "text-muted hover:text-ink"
            }`}
          >
            {(sheet === "account" || (isAccount && !sheet)) && (
              <span aria-hidden className="absolute inset-x-3 -top-1 h-[3px] bg-[var(--c-accent2)]" />
            )}
            <span className="relative">
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                <circle cx="12" cy="7" r="4" />
              </svg>
              {user && (
                <span
                  aria-hidden
                  className="absolute -top-0.5 -right-1 h-2 w-2 border border-[var(--c-card-solid)] bg-[var(--c-drop)]"
                />
              )}
            </span>
            <span className="whitespace-nowrap text-[11px] font-bold leading-none">Hesabım</span>
          </button>

          {/* 5. En sağ: Üç çizgi (Menü) */}
          <button
            type="button"
            onClick={() => toggle("menu")}
            aria-label={sheet === "menu" ? "Menüyü kapat" : "Menüyü aç"}
            aria-expanded={sheet === "menu"}
            className={`relative flex min-h-12 cursor-pointer flex-col items-center justify-end gap-1 pb-1.5 transition-colors ${
              sheet === "menu" || (isMenuPage && !sheet) ? "font-extrabold text-accent2" : "text-muted hover:text-ink"
            }`}
          >
            {(sheet === "menu" || (isMenuPage && !sheet)) && (
              <span aria-hidden className="absolute inset-x-3 -top-1 h-[3px] bg-[var(--c-accent2)]" />
            )}
            {sheet === "menu" ? (
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
                <path d="M4 6.5h16M4 12h16M4 17.5h16" />
              </svg>
            )}
            <span className="whitespace-nowrap text-[11px] font-bold leading-none">Menü</span>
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
