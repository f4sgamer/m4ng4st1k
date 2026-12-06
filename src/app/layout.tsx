import type { Metadata, Viewport } from "next";
import { Caveat, Dela_Gothic_One, JetBrains_Mono, M_PLUS_1p, Newsreader } from "next/font/google";
import { MobileBar } from "@/components/MobileBar";
import { SiteChrome } from "@/components/SiteChrome";
import { getAdSettings } from "@/lib/ads";
import { currentUser } from "@/lib/auth";
import { DEMO, SHOW_SECONDHAND, SITE_URL } from "@/lib/config";
import "./globals.css";

// Dela Gothic One ve M PLUS 1p Japonca fontlar: Google bunları yüzlerce unicode-range parçasına böler.
// preload açıkken her sayfa ~316 dosya (~3 MB) önceden indiriyordu; kapalıyken tarayıcı yalnızca
// sayfadaki karakterlerin (Latin + Türkçe) gerektirdiği birkaç parçayı indirir.
const displayFace = Dela_Gothic_One({ subsets: ["latin", "latin-ext"], weight: "400", preload: false, variable: "--font-display-face" });
const body = M_PLUS_1p({ subsets: ["latin", "latin-ext"], weight: ["400", "500", "700", "800"], preload: false, variable: "--font-body" });
const serif = Newsreader({ subsets: ["latin", "latin-ext"], weight: ["500", "600", "700"], preload: false, variable: "--font-serif" });
const hand = Caveat({ subsets: ["latin", "latin-ext"], weight: ["500", "600", "700"], preload: false, variable: "--font-hand" });
const mono = JetBrains_Mono({ subsets: ["latin", "latin-ext"], weight: ["400", "500"], preload: false, variable: "--font-mono" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Mangastik — En Ucuz Manga Fiyatları, Çıkış Takvimi, Haberler & Kitaplık", template: "%s | Mangastik" },
  description: "Türkiye'deki kitapçılarda en ucuz manga fiyatlarını anlık karşılaştır, gerçek indirimleri yakala, yeni çıkan mangaları ve Türkçe manga haberlerini takip et, kişisel kitaplığını notlarla paylaş.",
  robots: DEMO ? { index: false, follow: false } : undefined,
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#e1002d" },
    { media: "(prefers-color-scheme: dark)", color: "#a80022" },
  ],
};

function formatTodayTr(date: Date): string {
  const parts = new Intl.DateTimeFormat("tr-TR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    weekday: "long",
    timeZone: "Europe/Istanbul",
  }).formatToParts(date);
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  return `${p.day} ${p.month} ${p.year}, ${p.weekday}`;
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [user, ads] = await Promise.all([currentUser(), getAdSettings()]);
  const userBrief = user ? { email: user.email, handle: user.handle, role: user.role } : null;
  const dateLabel = formatTodayTr(new Date());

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
    <html
      lang="tr"
      className={`${displayFace.variable} ${body.variable} ${serif.variable} ${hand.variable} ${mono.variable}`}
      suppressHydrationWarning
    >
      <head>
        {ads.adsenseClient && <meta name="google-adsense-account" content={ads.adsenseClient} />}
        {ads.enabled && ads.adsenseClient && (
          <script
            async
            src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(ads.adsenseClient)}`}
            crossOrigin="anonymous"
          />
        )}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(localStorage.getItem("tema")==="dark"){document.documentElement.dataset.theme="dark";var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute("content","#a80022");}}catch(e){}`,
          }}
        />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteLd) }} />
      </head>
      <body className="min-h-dvh">
        {DEMO && (
          <p className="bg-[#15152b] px-4 py-1.5 text-center text-xs font-bold text-[#ffd400]">
            Örnek veri: fiyatlar, stoklar ve yayınevi eşleşmeleri gerçek değildir.
          </p>
        )}
        <SiteChrome user={userBrief} showSecondhand={SHOW_SECONDHAND} dateLabel={dateLabel}>
          {children}
        </SiteChrome>
        <MobileBar user={userBrief} showSecondhand={SHOW_SECONDHAND} />
      </body>
    </html>
  );
}
