import type { Metadata, Viewport } from "next";
import { Caveat, JetBrains_Mono, Newsreader, Plus_Jakarta_Sans } from "next/font/google";
import Link from "next/link";
import { AccountMenu } from "@/components/AccountMenu";
import { HeaderSearch } from "@/components/HeaderSearch";
import { ThemeToggle } from "@/components/ThemeToggle";
import { MobileBar } from "@/components/MobileBar";
import { currentUser } from "@/lib/auth";
import { DEMO, SHOW_SECONDHAND, SITE_URL } from "@/lib/config";
import "./globals.css";

const body = Plus_Jakarta_Sans({ subsets: ["latin", "latin-ext"], weight: ["400", "500", "600", "700"], variable: "--font-body" });
const serif = Newsreader({ subsets: ["latin", "latin-ext"], weight: ["500", "600", "700"], variable: "--font-serif" });
const hand = Caveat({ subsets: ["latin", "latin-ext"], weight: ["500", "600", "700"], preload: false, variable: "--font-hand" });
const mono = JetBrains_Mono({ subsets: ["latin", "latin-ext"], weight: ["400", "500"], preload: false, variable: "--font-mono" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Mangastik — En Ucuz Manga Fiyatları, Çıkış Takvimi, Haberler & Kitaplık", template: "%s | Mangastik" },
  description: "Türkiye'deki kitapçılarda en ucuz manga fiyatlarını anlık karşılaştır, gerçek indirimleri yakala, yeni çıkan mangaları ve Türkçe manga haberlerini takip et, kişisel kitaplığını notlarla paylaş.",
  robots: DEMO ? { index: false, follow: false } : undefined,
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#F6F3EE" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  const userBrief = user ? { email: user.email, handle: user.handle, role: user.role } : null;
  const websiteLd = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "Mangastik",
    url: SITE_URL,
    potentialAction: {
      "@type": "SearchAction",
      target: `${SITE_URL}/ara?q={search_term_string}`,
      "query-input": "required name=search_term_string",
    },
  };
  return (
    <html lang="tr" className={`${body.variable} ${serif.variable} ${hand.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `try{if(localStorage.getItem("tema")==="dark")document.documentElement.dataset.theme="dark"}catch(e){}` }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteLd) }} />
      </head>
      <body className="min-h-dvh pb-28 md:pb-0">
        {DEMO && (
          <p className="bg-[#1c1917] px-4 py-1.5 text-center text-xs font-medium text-[#f4efe8]">
            Örnek veri: fiyatlar, stoklar ve yayınevi eşleşmeleri gerçek değildir.
          </p>
        )}
        <header className="top">
          <div className="wrap flex items-center gap-2 py-2.5 md:gap-4 md:py-3">
            <Link href="/" className="logo shrink-0">Mangastik</Link>
            <nav aria-label="Ana menü" className="hidden items-center gap-0.5 text-[.88rem] md:flex">
              <Link href="/manga">Seriler</Link>
              <Link href="/takvim">Takvim</Link>
              <Link href="/haberler">Haberler</Link>
              <Link href="/kesfet">Keşfet</Link>
              <Link href="/oneri-botu" className="hidden lg:inline-block">Öneri Botu</Link>
              <Link href="/yayinevi" className="hidden xl:inline-block">Yayınevleri</Link>
              {SHOW_SECONDHAND && <Link href="/ikinci-el">İkinci El</Link>}
            </nav>

            {/* Sağ bölge: küçük genişleyen arama + tema + EN SAĞDA Giriş / Hesabım */}
            <div className="ml-auto flex items-center gap-2">
              <div className="hidden md:block">
                <HeaderSearch />
              </div>
              <ThemeToggle />
              <div className="hidden md:block">
                <AccountMenu user={userBrief} />
              </div>
              {/* Mobilde en sağda minimal tema + giriş kısayolu (detaylar alt bardaki Hesabım çekmecesinde) */}
              {!user && (
                <Link href="/giris" className="glass-btn rounded-full px-3 py-1 text-xs md:hidden">
                  Giriş
                </Link>
              )}
            </div>
          </div>
        </header>
        <main className="wrap py-4 md:py-8">{children}</main>
        <footer className="wrap mt-14 border-t border-line py-8 text-xs text-muted">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="max-w-2xl leading-relaxed">
              Mangastik; Türkiye’deki çevrimiçi kitapçıların manga fiyatlarını, gerçek indirimleri, çıkış takvimini ve Türkçe manga haberlerini tek yerde toplar. Mağaza ve haber bağlantıları iş ortağı yönlendirmesi içerebilir; fiyatını değiştirmez.
            </p>
            <nav className="flex flex-wrap gap-4">
              <Link href="/manga" className="hover:text-ink">Seriler</Link>
              <Link href="/kesfet" className="hover:text-ink">Keşfet</Link>
              <Link href="/oneri-botu" className="hover:text-ink">Öneri Botu</Link>
              <Link href="/haberler" className="hover:text-ink">Haberler</Link>
              <Link href="/takvim" className="hover:text-ink">Takvim</Link>
              <Link href="/yayinevi" className="hover:text-ink">Yayınevleri</Link>
              <Link href="/tara" className="hover:text-ink">Barkod Tara</Link>
              {SHOW_SECONDHAND && <Link href="/ikinci-el" className="hover:text-ink">İkinci El</Link>}
              <Link href="/gizlilik" className="hover:text-ink">Gizlilik</Link>
            </nav>
          </div>
        </footer>
        <MobileBar user={userBrief} />
      </body>
    </html>
  );
}

