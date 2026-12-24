import { fold } from "@/lib/text";

export type StoreLogoAsset = {
  /** Sitenin tam yatay kurumsal logosu (`/logos/...`). */
  full: string;
  /** Küçük kare alanlar için sitenin amblem / uygulama simgesi (`/logos/...`). */
  icon: string;
  /** Kareye yakın tam logolarda (D&R, Gerekli Şeyler) daha az iç boşluk bırakılır. */
  compactFull?: boolean;
  /** Tam kare kaplayan uygulama simgelerinde kenar boşluğu sıfırlanır. */
  fullBleedIcon?: boolean;
};

export const STORE_LOGOS: Record<string, StoreLogoAsset> = {
  kitapyurdu: {
    full: "/logos/kitapyurdu.png",
    icon: "/logos/kitapyurdu-icon.png",
    fullBleedIcon: true,
  },
  dr: {
    full: "/logos/dr.svg",
    icon: "/logos/dr.svg",
    compactFull: true,
  },
  idefix: {
    full: "/logos/idefix.svg",
    icon: "/logos/idefix-icon.svg",
  },
  "gerekli-seyler": {
    full: "/logos/gerekli-seyler.png",
    icon: "/logos/gerekli-seyler.png",
    compactFull: true,
  },
  "ravza-kitap": {
    full: "/logos/ravza-kitap.svg",
    icon: "/logos/ravza-kitap-icon.svg",
    fullBleedIcon: true,
  },
  kitapsec: {
    full: "/logos/kitapsec.png",
    icon: "/logos/kitapsec-icon.png",
  },
  "istanbul-kitapcisi": {
    full: "/logos/istanbul-kitapcisi.svg",
    icon: "/logos/istanbul-kitapcisi-icon.svg",
    fullBleedIcon: true,
  },
  "marmara-cizgi": {
    full: "/logos/marmara-cizgi.png",
    icon: "/logos/marmara-cizgi.png",
    compactFull: true,
    fullBleedIcon: true,
  },
  "destek-dukkan": {
    full: "/logos/destek-dukkan.png",
    icon: "/logos/destek-dukkan.png",
    compactFull: true,
  },
  /** Geçici yazı logosu: resmi logo dosyası eklenince değiştirilmeli. */
  "komik-seyler": {
    full: "/logos/komik-seyler.svg",
    icon: "/logos/komik-seyler-icon.svg",
  },
  "kitap-ambari": {
    full: "/logos/kitap-ambari.png",
    icon: "/logos/kitap-ambari-icon.png",
  },
  "amazon-tr": {
    full: "/logos/amazon-tr.svg",
    icon: "/logos/amazon-tr-icon.svg",
  },
  trendyol: {
    full: "/logos/trendyol.svg",
    icon: "/logos/trendyol-icon.png",
    fullBleedIcon: true,
  },
  hepsiburada: {
    full: "/logos/hepsiburada.svg",
    icon: "/logos/hepsiburada-icon.png",
    fullBleedIcon: true,
  },
  "bkm-kitap": {
    full: "/logos/bkm-kitap.png",
    icon: "/logos/bkm-kitap-icon.png",
  },
  pandora: {
    full: "/logos/pandora.png",
    icon: "/logos/pandora-icon.png",
    fullBleedIcon: true,
  },
};

export function resolveStoreLogo(slug?: string | null, name?: string): StoreLogoAsset | null {
  if (slug && STORE_LOGOS[slug]) return STORE_LOGOS[slug];
  const f = fold(name ?? "");
  if (f.includes("amazon")) return STORE_LOGOS["amazon-tr"];
  if (f.includes("trendyol")) return STORE_LOGOS.trendyol;
  if (f.includes("hepsiburada")) return STORE_LOGOS.hepsiburada;
  if (f.includes("kitapyurdu")) return STORE_LOGOS.kitapyurdu;
  if (f === "dr" || f.includes("d r") || f.includes("d&r")) return STORE_LOGOS.dr;
  if (f.includes("idefix")) return STORE_LOGOS.idefix;
  if (f.includes("komik seyler") || f.includes("komikseyler")) return STORE_LOGOS["komik-seyler"];
  if (f.includes("gerekli")) return STORE_LOGOS["gerekli-seyler"];
  if (f.includes("ravza")) return STORE_LOGOS["ravza-kitap"];
  if (f.includes("kitapsec")) return STORE_LOGOS.kitapsec;
  if (f.includes("istanbul")) return STORE_LOGOS["istanbul-kitapcisi"];
  if (f.includes("ambar")) return STORE_LOGOS["kitap-ambari"];
  if (f.includes("marmara")) return STORE_LOGOS["marmara-cizgi"];
  if (f.includes("destek dukkan") || f.includes("athica")) return STORE_LOGOS["destek-dukkan"];
  if (f.includes("bkm")) return STORE_LOGOS["bkm-kitap"];
  if (f.includes("pandora")) return STORE_LOGOS.pandora;
  return null;
}

/**
 * Satış kanallarının resmi site logoları:
 * - `md` / `lg` (veya `variant="full"`): sitenin tam yatay logosunu beyaz zeminli dergi çerçevesinde gösterir.
 * - `xs` / `sm` (veya `variant="icon"`): sitenin resmi amblem/simge logosunu kompakt kare rozette gösterir.
 * Tüm görseller yerel `/logos/` klasöründen sunulur; harici CDN kesintilerinden etkilenmez ve koyu temada da net okunur.
 */
export function StoreLogo({
  slug,
  name,
  size = "md",
  variant,
}: {
  slug?: string | null;
  name: string;
  size?: "xs" | "sm" | "md" | "lg";
  variant?: "full" | "icon";
}) {
  const asset = resolveStoreLogo(slug, name);
  const mode = variant ?? (size === "md" || size === "lg" ? "full" : "icon");

  if (!asset) {
    const dim =
      size === "xs"
        ? "h-5 w-5"
        : size === "sm"
          ? "h-6 w-6"
          : size === "lg"
            ? "h-11 w-11"
            : "h-9 w-9";
    return (
      <span
        aria-hidden
        title={name}
        className={`inline-flex shrink-0 items-center justify-center rounded-md border border-[var(--glass-border)] bg-white text-[#15152b] select-none ${dim}`}
      >
        <svg viewBox="0 0 24 24" className="h-3/5 w-3/5" fill="none" stroke="currentColor" strokeWidth="2.1">
          <path d="M4 9l1.5-4h13L20 9M4 9h16v10a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V9zm5 0v3a3 3 0 0 0 6 0V9" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    );
  }

  if (mode === "full") {
    const box =
      size === "xs"
        ? "h-6 w-[64px]"
        : size === "sm"
          ? "h-7 w-[76px]"
          : size === "lg"
            ? "h-11 w-[116px] sm:h-12 sm:w-[132px]"
            : "h-9 w-[88px] sm:h-10 sm:w-[104px]";
    const pad = asset.compactFull
      ? size === "lg"
        ? "px-1.5 py-1"
        : "px-1 py-0.5"
      : size === "lg"
        ? "px-2.5 py-1.5"
        : "px-2 py-1";

    return (
      <span
        aria-hidden
        title={name}
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-md border border-[var(--glass-border)] bg-white select-none ${box} ${pad}`}
      >
        <img
          src={asset.full}
          alt=""
          loading="lazy"
          decoding="async"
          className="h-full w-full object-contain"
        />
      </span>
    );
  }

  const box =
    size === "xs"
      ? "h-5 w-5"
      : size === "sm"
        ? "h-6 w-6"
        : size === "lg"
          ? "h-10 w-10"
          : "h-8 w-8";
  const pad = asset.fullBleedIcon ? "p-0" : size === "xs" ? "p-[1.5px]" : "p-0.5";

  return (
    <span
      aria-hidden
      title={name}
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-md border border-[var(--glass-border)] bg-white select-none ${box} ${pad}`}
    >
      <img
        src={asset.icon}
        alt=""
        loading="lazy"
        decoding="async"
        className={`h-full w-full ${asset.fullBleedIcon ? "object-cover" : "object-contain"}`}
      />
    </span>
  );
}

