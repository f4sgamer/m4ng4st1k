"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { AccountMenu } from "./AccountMenu";
import { HeaderSearch } from "./HeaderSearch";
import { ThemeToggle } from "./ThemeToggle";

type UserBrief = { email: string; handle: string | null; role: string } | null;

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
  { href: "/kesfet", label: "Keşfet" },
  { href: "/oneri-botu", label: "Öneri Botu" },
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

            <nav aria-label="Ana menü">
              {NAV_LINKS.map((item) => {
                const active = !isHome && (pathname === item.href || pathname.startsWith(`${item.href}/`));
                return (
                  <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined}>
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
              {!isHome && (
                <div className="hidden md:block">
                  <HeaderSearch />
                </div>
              )}
              <ThemeToggle />
              <AccountMenu user={user} />
            </div>
          </div>
        </div>
      </header>

      <main className={isHome ? "flex-1" : "wrap flex-1 py-5 md:py-9"}>
        {children}
      </main>

      <footer className={`mag-ft ${isHome ? "" : "mt-14"}`}>
        <div className="mag-in">
          <nav aria-label="Alt menü">
            <Link href="/manga">Seriler</Link>
            <Link href="/takvim">Takvim</Link>
            <Link href="/haberler">Haberler</Link>
            <Link href="/kesfet">Keşfet</Link>
            <Link href="/oneri-botu">Öneri Botu</Link>
            <Link href="/yayinevi">Yayınevleri</Link>
            <Link href="/tara">Barkod Tara</Link>
            {showSecondhand && <Link href="/ikinci-el">İkinci El</Link>}
            <Link href="/gizlilik">Gizlilik</Link>
          </nav>
          <p>
            Mangastik, Amazon Gelir Ortaklığı ve diğer iş ortağı programları kapsamında nitelikli satın alımlardan komisyon kazanabilir; bu durum ödediğin fiyatı değiştirmez. Kapak görselleri ilgili yayınevi ve mağazalara aittir.
          </p>
          <p className="mt-2 font-semibold">
            <a
              href="https://oyapar.com"
              target="_blank"
              rel="noopener noreferrer"
              className="underline decoration-current/60 underline-offset-2 hover:decoration-current"
            >
              oyapar.com
            </a>{" "}
            ile yapılmıştır. 2026
          </p>
        </div>
      </footer>
    </div>
  );
}

function ChromeWithPath(props: ShellProps) {
  const pathname = usePathname() || "/";
  return <ChromeInner {...props} pathname={pathname} />;
}

/** Dergi stili üst çubuk, sayfa gövdesi (ana sayfada tam genişlik, alt sayfalarda .wrap) ve kırmızı altbilgi. */
export function SiteChrome(props: ShellProps) {
  return (
    <Suspense fallback={<ChromeInner {...props} pathname="/" />}>
      <ChromeWithPath {...props} />
    </Suspense>
  );
}
