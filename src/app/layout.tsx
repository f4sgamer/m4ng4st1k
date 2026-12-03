import type { Metadata, Viewport } from "next";
import { Barlow, Barlow_Semi_Condensed, Dela_Gothic_One } from "next/font/google";
import Link from "next/link";
import { SearchForm } from "@/components/SearchForm";
import { ThemeToggle } from "@/components/ThemeToggle";
import { BookStage } from "@/components/BookStage";
import { MobileBar } from "@/components/MobileBar";
import { currentUser } from "@/lib/auth";
import { DEMO, SITE_URL } from "@/lib/config";
import "./globals.css";

const body = Barlow({ subsets: ["latin", "latin-ext"], weight: ["400", "500", "600", "700"], variable: "--font-body" });
const head = Barlow_Semi_Condensed({ subsets: ["latin", "latin-ext"], weight: ["500", "600", "700"], variable: "--font-head" });
const logo = Dela_Gothic_One({ subsets: ["latin"], weight: "400", preload: false, variable: "--font-logo" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Mangastik: Her cildin en ucuz fiyatı", template: "%s | Mangastik" },
  description: "Türkiye'deki mağazalarda satılan mangaların fiyatlarını karşılaştır, her cildi en ucuza bul.",
  robots: DEMO ? { index: false, follow: false } : undefined,
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#FFDC00" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  return (
    <html lang="tr" className={`${body.variable} ${head.variable} ${logo.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `try{if(localStorage.getItem("tema")==="dark")document.documentElement.dataset.theme="dark"}catch(e){}` }} />
      </head>
      <body className="min-h-dvh pb-20 md:pb-0">
        {DEMO && (
          <p className="bg-[#111] px-4 py-1.5 text-center text-xs font-medium text-white">
            Örnek veri: fiyatlar, stoklar ve yayınevi eşleşmeleri gerçek değildir.
          </p>
        )}
        <header className="top">
          <div className="wrap flex items-center gap-6 py-3">
            <Link href="/" className="logo">Mangastik</Link>
            <div className="hidden max-w-2xl flex-1 md:block"><SearchForm /></div>
            <nav className="ml-auto flex items-center gap-5 text-[.95rem]">
              <Link href="/manga" className="hidden md:block">Kitaplık</Link>
              <Link href="/kesfet" className="hidden lg:block">Keşfet</Link>
              <Link href="/takvim" className="hidden lg:block">Takvim</Link>
              <Link href="/yayinevi" className="hidden xl:block">Yayınevleri</Link>
              <Link href="/tara" className="hidden md:block">Tara</Link>
              {user?.role === "admin" && <Link href="/yonetim" className="">Yönetim</Link>}
              <Link href={user ? "/kitapligim" : "/giris"} className="">{user ? "Hesabım" : "Giriş yap"}</Link>
              <ThemeToggle />
            </nav>
          </div>
        </header>
        <BookStage><main className="wrap py-6 md:py-8">{children}</main></BookStage>
        <footer className="wrap mt-8 border-t border-line py-6 text-xs text-muted">
          Mağaza bağlantıları affiliate bağlantısı olabilir; satın alımlardan komisyon kazanabiliriz. Bu, fiyatını değiştirmez. Kapak görselleri ilgili yayınevi ve mağazalara aittir. <Link href="/gizlilik" className="underline">Gizlilik</Link>
        </footer>
        <MobileBar />
      </body>
    </html>
  );
}
