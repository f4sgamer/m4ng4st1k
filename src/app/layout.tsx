import type { Metadata, Viewport } from "next";
import { Caveat, JetBrains_Mono, Newsreader, Plus_Jakarta_Sans } from "next/font/google";
import Link from "next/link";
import { SearchForm } from "@/components/SearchForm";
import { ThemeToggle } from "@/components/ThemeToggle";
import { MobileBar } from "@/components/MobileBar";
import { currentUser } from "@/lib/auth";
import { DEMO, SITE_URL } from "@/lib/config";
import "./globals.css";

const body = Plus_Jakarta_Sans({ subsets: ["latin", "latin-ext"], weight: ["400", "500", "600", "700"], variable: "--font-body" });
const serif = Newsreader({ subsets: ["latin", "latin-ext"], weight: ["500", "600", "700"], variable: "--font-serif" });
const hand = Caveat({ subsets: ["latin", "latin-ext"], weight: ["500", "600", "700"], preload: false, variable: "--font-hand" });
const mono = JetBrains_Mono({ subsets: ["latin", "latin-ext"], weight: ["400", "500"], preload: false, variable: "--font-mono" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Mangastik — En Ucuz Manga Fiyatları, İkinci El, Çıkış Takvimi & Kitaplık", template: "%s | Mangastik" },
  description: "Türkiye'deki mağazalarda en ucuz manga fiyatlarını karşılaştır, ikinci el ilanları tara, yeni çıkan mangaları ve haberleri takip et, kişisel kitaplığını notlarla paylaş.",
  robots: DEMO ? { index: false, follow: false } : undefined,
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#F6F3EE" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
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
      <body className="min-h-dvh pb-24 md:pb-0">
        {DEMO && (
          <p className="bg-[#1c1917] px-4 py-1.5 text-center text-xs font-medium text-[#f4efe8]">
            Örnek veri: fiyatlar, stoklar ve yayınevi eşleşmeleri gerçek değildir.
          </p>
        )}
        <header className="top">
          <div className="wrap flex items-center gap-4 py-3">
            <Link href="/" className="logo shrink-0">Mangastik</Link>
            <div className="hidden max-w-xl flex-1 md:block"><SearchForm /></div>
            <nav aria-label="Ana menü" className="ml-auto flex items-center gap-1 text-[.88rem]">
              <Link href="/manga" className="hidden md:block">Seriler</Link>
              <Link href="/ikinci-el" className="hidden md:block">İkinci El</Link>
              <Link href="/takvim" className="hidden lg:block">Takvim</Link>
              <Link href="/haberler" className="hidden lg:block">Haberler</Link>
              <Link href="/kesfet" className="hidden xl:block">Keşfet</Link>
              {user?.role === "admin" && <Link href="/yonetim">Yönetim</Link>}
              <Link href={user ? "/kitapligim" : "/giris"} className="glass-pill ml-1 px-3.5 py-1.5 font-semibold">
                {user ? "Kitaplığım" : "Giriş"}
              </Link>
              <ThemeToggle />
            </nav>
          </div>
        </header>
        <main className="wrap py-6 md:py-9">{children}</main>
        <footer className="wrap mt-14 border-t border-line py-8 text-xs text-muted">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="max-w-2xl leading-relaxed">
              Mangastik; Türkiye’deki çevrimiçi kitapçıların manga fiyatlarını, çıkış takvimini, haberleri ve ikinci el ilanları tek yerde toplar. Mağaza bağlantıları affiliate içerebilir; fiyatını değiştirmez.
            </p>
            <nav className="flex flex-wrap gap-4">
              <Link href="/manga" className="hover:text-ink">Seriler</Link>
              <Link href="/ikinci-el" className="hover:text-ink">İkinci El</Link>
              <Link href="/haberler" className="hover:text-ink">Haberler</Link>
              <Link href="/yayinevi" className="hover:text-ink">Yayınevleri</Link>
              <Link href="/tara" className="hover:text-ink">Barkod Tara</Link>
              <Link href="/gizlilik" className="hover:text-ink">Gizlilik</Link>
            </nav>
          </div>
        </footer>
        <MobileBar />
      </body>
    </html>
  );
}
