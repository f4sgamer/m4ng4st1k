"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AccountMenu } from "./AccountMenu";
import { HeaderSearch } from "./HeaderSearch";
import { InstallAppButton } from "./PwaSupport";
import { SeasonLayer, SeasonToggle } from "./Season";
import { ThemeToggle } from "./ThemeToggle";
import { seasonAllowed, type Season } from "@/lib/season";

type UserBrief = { email: string; handle: string | null; role: string; unread?: number } | null;

type ShellProps = {
  user: UserBrief;
  showSecondhand: boolean;
  dateLabel: string;
  season: Season | null;
  children: React.ReactNode;
};

const NAV_LINKS = [
  { href: "/manga", label: "Seriler" },
  { href: "/takvim", label: "Takvim" },
  { href: "/haberler", label: "Haberler" },
  { href: "/topluluk", label: "Topluluk" },
  { href: "/kesfet", label: "Keşfet" },
  { href: "/yayinevi", label: "Yayınevleri" },
] as const;

function ChromeInner({
  pathname,
  user,
  showSecondhand,
  dateLabel,
  season: current,
  children,
}: ShellProps & { pathname: string }) {
  const isHome = pathname === "/";
  // Sohbet ekranı uygulama gibi davranır: altbilgi yok, sayfa değil mesajlar kayar.
  const chat = /^\/tartisma\/\d+/.test(pathname) ? "mag-chat mag-chat-room" : pathname === "/sohbet" ? "mag-chat" : "";

  const season = seasonAllowed(pathname) ? current : null;

  return (
    <div className={`mag-shell ${isHome ? "mag-home" : ""} ${chat}`} data-mevsim={season?.key}>
      <header className="mag-topbar">
        <div className="mag-in">
          <div className="mag-bar">
            {isHome ? (
              <span className="mag-bar-date">{dateLabel}</span>
            ) : (
              <Link href="/" className="mag-bar-brand">
                Mangastik
              </Link>
            )}

            <nav aria-label="Ana menü">
              {NAV_LINKS.map((item) => {
                const active = !isHome && (pathname === item.href || pathname.startsWith(`${item.href}/`) || (item.href === "/kesfet" && pathname === "/oneri-asistani"));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                  >
                    {item.label}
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
              <div className={isHome ? "hidden" : "hidden md:block"}>
                <HeaderSearch />
              </div>
              {/* Telefonda tema düğmesi Menü çekmecesinde de var; girişliyken burada yer açılır */}
              <span className={user ? "hidden sm:contents" : "contents"}><ThemeToggle /></span>
              <Link href="/sohbet" className="mag-ico" aria-label="Sohbet odaları" title="Sohbet" aria-current={chat ? "page" : undefined}>
                <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M21 11.5a8.4 8.4 0 0 1-12.3 7.4L3 21l2.1-5.7A8.4 8.4 0 1 1 21 11.5zM8.5 11.5h.01M12.5 11.5h.01M16.5 11.5h.01" />
                </svg>
              </Link>
              {user && (
                <Link
                  href="/bildirimler"
                  className="mag-ico"
                  aria-label={user.unread ? `Bildirimler (${user.unread} okunmamış)` : "Bildirimler"}
                  title="Bildirimler"
                >
                  <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0" />
                  </svg>
                  {Boolean(user.unread) && (
                    <span className="mag-ico-n">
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
        {season && <SeasonLayer season={season} />}
        {children}
      </main>

      {!chat && <footer className="mag-ft">
        <div className="mag-in">
          <nav aria-label="Alt menü">
            <Link href="/manga">Seriler</Link>
            <Link href="/takvim">Takvim</Link>
            <Link href="/haberler">Haberler</Link>
            <Link href="/anime-fuarlari">Anime Fuarları</Link>
            <Link href="/topluluk">Topluluk</Link>
            <Link href="/sohbet">Sohbet</Link>
            <Link href="/kesfet">Keşfet</Link>
            <Link href="/tur">Manga Türleri</Link>
            <Link href="/oneri-asistani">Öneri Asistanı</Link>
            <Link href="/yayinevi">Yayınevleri</Link>
            <Link href="/tara">Barkod Tara</Link>
            {showSecondhand && <Link href="/ikinci-el">İkinci El</Link>}
            <Link href="/manga-rehberi">Manga Rehberi</Link>
            <Link href="/hakkimizda">Hakkımızda</Link>
            <Link href="/iletisim">İletişim</Link>
            <Link href="/kullanim-kosullari">Kullanım Koşulları</Link>
            <Link href="/gizlilik">Gizlilik</Link>
          </nav>
          <p>
            Mangastik, iş ortağı bağlantılarından komisyon kazanabilir.{" "}
            <Link href="/gizlilik#sorumluluk-reddi" className="underline underline-offset-4">Sorumluluk reddi</Link>
          </p>
          <div className="mag-ft-sub flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <span>© {dateLabel.match(/\d{4}/)?.[0] ?? "2026"} Mangastik</span>
            <InstallAppButton className="w-fit font-semibold underline underline-offset-4 hover:text-ink" />
            <Link
              href="/gizlilik"
              className="w-fit underline underline-offset-4 hover:text-ink"
            >
              Çerez Tercihleri
            </Link>
            {season && <SeasonToggle />}
            <span>
              <a
                href="https://oyapar.com"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold hover:text-ink hover:underline hover:underline-offset-4"
              >
                Oyapar
              </a>{" "}
              altyapısıyla hazırlanmıştır.
            </span>
          </div>
        </div>
      </footer>}
    </div>
  );
}

/** Yönetim panelinin kendi kabuğu var (AdminShell). Yetkisiz ziyaretçi 404'ü sitenin kabuğunda görür. */
export const isAdminPanel = (pathname: string, role?: string) => role === "admin" && /^\/yonetim(\/|$)/.test(pathname);

/**
 * Yapışkan üst çubuk, sayfa gövdesi ve altbilgi.
 * Not: Burada Suspense sarmalayıcı KULLANILMAZ. Eskiden fallback olarak aynı ağaç (children dahil) bir kez
 * daha render ediliyordu; ham HTML'de her sayfa iki kez yer alıyor, sayfa boyutu ikiye katlanıyor ve
 * arama motorları iki H1 / yinelenen içerik görüyordu. cacheComponents kapalıyken usePathname askıya almaz.
 */
export function SiteChrome(props: ShellProps) {
  const pathname = usePathname() || "/";
  if (isAdminPanel(pathname, props.user?.role)) return <>{props.children}</>;
  return <ChromeInner {...props} pathname={pathname} />;
}
