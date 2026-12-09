"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AccountMenu } from "./AccountMenu";
import { HeaderSearch } from "./HeaderSearch";
import { InstallAppButton } from "./PwaSupport";
import { ThemeToggle } from "./ThemeToggle";

type UserBrief = { email: string; handle: string | null; role: string; unread?: number } | null;

type ShellProps = {
  user: UserBrief;
  showSecondhand: boolean;
  dateLabel: string;
  children: React.ReactNode;
};

const NAV_LINKS = [
  { href: "/manga", label: "Seriler" },
  { href: "/takvim", label: "Takvim" },
  { href: "/haberler", label: "Haberler" },
  { href: "/topluluk", label: "Topluluk" },
  { href: "/kesfet", label: "Keşfet" },
  { href: "/oneri-asistani", label: "Öneri Asistanı" },
  { href: "/yayinevi", label: "Yayınevleri" },
] as const;

function ChromeInner({
  pathname,
  user,
  showSecondhand,
  dateLabel,
  children,
}: ShellProps & { pathname: string }) {
  const isHome = pathname === "/";

  return (
    <div className="mag-shell">
      <header className={`mag-topbar ${isHome ? "" : "mag-topbar-sticky"}`}>
        <div className="mag-in">
          <div className="mag-bar">
            {isHome ? (
              <span className="mag-bar-date">{dateLabel}</span>
            ) : (
              <Link href="/" className="mag-bar-brand">
                Mangastik
              </Link>
            )}

            <nav aria-label="Ana menü" className={isHome ? undefined : "mag-bar-sub-nav"}>
              {NAV_LINKS.map((item) => {
                const active = !isHome && (pathname === item.href || pathname.startsWith(`${item.href}/`));
                const isAi = item.href === "/oneri-asistani";
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={isAi ? "mag-nav-ai" : undefined}
                  >
                    {item.label}
                    {isAi && <span className="mag-nav-ai-tag">AI</span>}
                  </Link>
                );
              })}
              {showSecondhand && (
                <Link
                  href="/ikinci-el"
                  aria-current={pathname.startsWith("/ikinci-el") ? "page" : undefined}
                >
                  İkinci El
                </Link>
              )}
            </nav>

            <div className="mag-bar-actions">
              {!isHome && (
                <div className="hidden md:block">
                  <HeaderSearch />
                </div>
              )}
              <ThemeToggle />
              {user && (
                <Link
                  href="/bildirimler"
                  className="mag-in1 relative !px-2"
                  aria-label={user.unread ? `Bildirimler (${user.unread} okunmamış)` : "Bildirimler"}
                  title="Bildirimler"
                >
                  <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0" />
                  </svg>
                  {Boolean(user.unread) && (
                    <span className="absolute -top-1.5 -right-1.5 min-w-4 rounded-full bg-[var(--mag-cover-bg)] px-1 text-center text-[10px] leading-4 font-extrabold text-white">
                      {user.unread! > 99 ? "99+" : user.unread}
                    </span>
                  )}
                </Link>
              )}
              <AccountMenu user={user} />
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {children}
      </main>

      <footer className="mag-ft">
        <div className="mag-in">
          <nav aria-label="Alt menü">
            <Link href="/manga">Seriler</Link>
            <Link href="/takvim">Takvim</Link>
            <Link href="/haberler">Haberler</Link>
            <Link href="/anime-fuarlari">Anime Fuarları</Link>
            <Link href="/topluluk">Topluluk</Link>
            <Link href="/kesfet">Keşfet</Link>
            <Link href="/tur">Manga Türleri</Link>
            <Link href="/oneri-asistani">Öneri Asistanı</Link>
            <Link href="/yayinevi">Yayınevleri</Link>
            <Link href="/tara">Barkod Tara</Link>
            {showSecondhand && <Link href="/ikinci-el">İkinci El</Link>}
            <Link href="/manga-rehberi">Manga Rehberi</Link>
            <Link href="/gizlilik">Gizlilik</Link>
          </nav>
          <p>
            Mangastik, iş ortağı bağlantılarından komisyon kazanabilir.{" "}
            <Link href="/gizlilik#sorumluluk-reddi" className="underline underline-offset-4">Sorumluluk reddi</Link>
          </p>
          <div className="mt-6 flex flex-col gap-2.5 border-t border-white/25 pt-5 text-xs text-white/85 sm:flex-row sm:items-center sm:justify-between">
            <span>© 2026 Mangastik. Tüm hakları saklıdır.</span>
            <InstallAppButton className="w-fit font-semibold underline decoration-white/60 underline-offset-4 hover:text-white hover:decoration-white" />
            <Link
              href="/gizlilik"
              className="w-fit underline decoration-white/60 underline-offset-4 hover:text-white hover:decoration-white"
            >
              Çerez Tercihleri
            </Link>
            <span>
              <a
                href="https://oyapar.com"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold hover:text-white hover:underline hover:underline-offset-4"
              >
                Oyapar
              </a>{" "}
              altyapısıyla hazırlanmıştır.
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}

/**
 * Dergi stili üst çubuk, sayfa gövdesi (ana sayfada tam genişlik, alt sayfalarda .wrap) ve kırmızı altbilgi.
 * Not: Burada Suspense sarmalayıcı KULLANILMAZ. Eskiden fallback olarak aynı ağaç (children dahil) bir kez
 * daha render ediliyordu; ham HTML'de her sayfa iki kez yer alıyor, sayfa boyutu ikiye katlanıyor ve
 * arama motorları iki H1 / yinelenen içerik görüyordu. cacheComponents kapalıyken usePathname askıya almaz.
 */
export function SiteChrome(props: ShellProps) {
  const pathname = usePathname() || "/";
  return <ChromeInner {...props} pathname={pathname} />;
}
