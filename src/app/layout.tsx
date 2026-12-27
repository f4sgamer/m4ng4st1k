import type { Metadata, Viewport } from "next";
import { Caveat, Dela_Gothic_One, JetBrains_Mono, M_PLUS_1p, Newsreader } from "next/font/google";
import { Suspense } from "react";
import { MobileBar } from "@/components/MobileBar";
import { Motion } from "@/components/Motion";
import { PwaRegister } from "@/components/PwaSupport";
import { SiteChrome } from "@/components/SiteChrome";
import { VisitTracker } from "@/components/VisitTracker";
import { getAdSettings } from "@/lib/ads";
import { currentUser } from "@/lib/auth";
import { unreadCount } from "@/lib/notify";
import { endSeasonPreview } from "@/app/yonetim/islemler";
import { SEASONS } from "@/lib/season";
import { getSeason } from "@/lib/season-server";
import { DEMO, SHOW_SECONDHAND, SITE_URL } from "@/lib/config";
import { DEFAULT_OG_IMAGES } from "@/lib/seo";
import "./globals.css";

// Dela Gothic One ve M PLUS 1p Japonca fontlar: Google bunları yüzlerce unicode-range parçasına böler.
// preload açıkken her sayfa ~316 dosya (~3 MB) önceden indiriyordu; kapalıyken tarayıcı yalnızca
// sayfadaki karakterlerin (Latin + Türkçe) gerektirdiği birkaç parçayı indirir.
const displayFace = Dela_Gothic_One({ subsets: ["latin", "latin-ext"], weight: "400", preload: false, variable: "--font-display-face" });
const body = M_PLUS_1p({ subsets: ["latin", "latin-ext"], weight: ["400", "500", "700", "800"], preload: false, variable: "--font-body" });
const serif = Newsreader({ subsets: ["latin", "latin-ext"], weight: ["500", "600", "700"], preload: false, variable: "--font-serif" });
const hand = Caveat({ subsets: ["latin", "latin-ext"], weight: ["500", "600", "700"], preload: false, variable: "--font-hand" });
const mono = JetBrains_Mono({ subsets: ["latin", "latin-ext"], weight: ["400", "500"], preload: false, variable: "--font-mono" });

const SITE_DESCRIPTION =
  "Türkiye'deki kitapçılarda en ucuz manga fiyatlarını anlık karşılaştır: Türkçe manga serileri, cilt cilt fiyatlar, yeni çıkan mangalar, çıkış takvimi, anime devam rehberi ve Türkçe manga haberleri.";

// Arama motoru doğrulama kodları ortam değişkeninden okunur (Search Console / Bing / Yandex).
const verificationOther: Record<string, string> = {};
if (process.env.BING_SITE_VERIFICATION) verificationOther["msvalidate.01"] = process.env.BING_SITE_VERIFICATION;

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Mangastik — En Ucuz Manga Fiyatları ve Türkçe Manga Serileri", template: "%s | Mangastik" },
  description: SITE_DESCRIPTION,
  applicationName: "Mangastik",
  keywords: [
    "manga", "türkçe manga", "manga fiyatları", "en ucuz manga", "manga satın al", "manga kitap", "manga seti",
    "yeni çıkan mangalar", "manga çıkış takvimi", "manga haberleri", "manga önerileri", "anime devamı manga",
    "manga indirim", "manga karşılaştırma", "shonen", "seinen", "shoujo",
  ],
  category: "books",
  creator: "Mangastik",
  publisher: "Mangastik",
  formatDetection: { telephone: false, email: false, address: false },
  openGraph: {
    type: "website",
    siteName: "Mangastik",
    locale: "tr_TR",
    title: "Mangastik — En Ucuz Manga Fiyatları ve Türkçe Manga Serileri",
    description: SITE_DESCRIPTION,
    images: DEFAULT_OG_IMAGES,
  },
  twitter: {
    card: "summary_large_image",
    title: "Mangastik — En Ucuz Manga Fiyatları ve Türkçe Manga Serileri",
    description: SITE_DESCRIPTION,
    images: DEFAULT_OG_IMAGES.map((i) => i.url),
  },
  robots: DEMO
    ? { index: false, follow: false }
    : { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 } },
  verification: {
    google: process.env.GOOGLE_SITE_VERIFICATION || "KbpfSkO23fA895yxEVu98_8qxcXzC_2MwZFL4D6hoRM",
    yandex: process.env.YANDEX_SITE_VERIFICATION || undefined,
    other: verificationOther,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Klavye açılınca sohbetin yazma alanı klavyenin üstünde kalır.
  interactiveWidget: "resizes-content",
  themeColor: "#f7f7fa",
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
  const [user, ads, { season, preview }] = await Promise.all([currentUser(), getAdSettings(), getSeason()]);
  const unread = user ? await unreadCount(user.id).catch(() => 0) : 0;
  const userBrief = user ? { email: user.email, handle: user.handle, role: user.role, unread } : null;
  const dateLabel = formatTodayTr(new Date());

  const websiteLd = [
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      name: "Mangastik",
      alternateName: ["Mangastik.com", "Manga Fiyat Karşılaştırma"],
      url: SITE_URL,
      inLanguage: "tr-TR",
      description: SITE_DESCRIPTION,
      publisher: { "@id": `${SITE_URL}/#organization` },
      potentialAction: {
        "@type": "SearchAction",
        target: { "@type": "EntryPoint", urlTemplate: `${SITE_URL}/ara?q={search_term_string}` },
        "query-input": "required name=search_term_string",
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: "Mangastik",
      url: SITE_URL,
      logo: { "@type": "ImageObject", url: `${SITE_URL}/icon-512.png`, width: 512, height: 512 },
      description: SITE_DESCRIPTION,
      areaServed: { "@type": "Country", name: "Türkiye" },
    },
  ];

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
            __html: `try{if(localStorage.getItem("tema")==="dark"){document.documentElement.dataset.theme="dark";var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute("content","#0c0c17");}if(localStorage.getItem("susler")==="kapali")document.documentElement.dataset.susler="kapali";}catch(e){}`,
          }}
        />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteLd).replace(/</g, "\\u003c") }} />
      </head>
      <body className="min-h-dvh">
        {DEMO && (
          <p className="bg-[#15152b] px-4 py-1.5 text-center text-xs font-bold text-[#ffd400]">
            Örnek veri: fiyatlar, stoklar ve yayınevi eşleşmeleri gerçek değildir.
          </p>
        )}
        <SiteChrome user={userBrief} showSecondhand={SHOW_SECONDHAND} dateLabel={dateLabel} season={season}>
          {children}
        </SiteChrome>
        {preview && season && (
          <form action={endSeasonPreview} className="season-preview">
            <span>Önizleme: <b>{SEASONS[season.key].label}</b> (yalnızca sen görüyorsun)</span>
            <button className="cursor-pointer font-bold underline underline-offset-4">Bitir</button>
          </form>
        )}
        <MobileBar user={userBrief} showSecondhand={SHOW_SECONDHAND} />
        <Suspense fallback={null}>
          <Motion />
        </Suspense>
        <VisitTracker />
        <PwaRegister sessionKey={user ? String(user.id) : null} />
      </body>
    </html>
  );
}
