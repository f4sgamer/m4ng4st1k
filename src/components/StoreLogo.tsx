import { fold } from "@/lib/text";

type Brand = {
  bg: string;
  fg: string;
  ring: string;
  mono: string;
  icon: "book" | "dr" | "idefix" | "star" | "shelf" | "box" | "bridge" | "bag" | "smile";
};

const BRANDS: Record<string, Brand> = {
  kitapyurdu: { bg: "#ea580c", fg: "#ffffff", ring: "#fb923c", mono: "KY", icon: "book" },
  dr: { bg: "#1d4ed8", fg: "#ffffff", ring: "#60a5fa", mono: "D&R", icon: "dr" },
  idefix: { bg: "#0f172a", fg: "#38bdf8", ring: "#0ea5e9", mono: "id", icon: "idefix" },
  "gerekli-seyler": { bg: "#b91c1c", fg: "#fef08a", ring: "#ef4444", mono: "GŞ", icon: "star" },
  "ravza-kitap": { bg: "#15803d", fg: "#ffffff", ring: "#4ade80", mono: "RK", icon: "shelf" },
  kitapsec: { bg: "#0284c7", fg: "#ffffff", ring: "#38bdf8", mono: "KS", icon: "book" },
  "istanbul-kitapcisi": { bg: "#7c2d12", fg: "#fef3c7", ring: "#d97706", mono: "İK", icon: "bridge" },
  "kitap-ambari": { bg: "#92400e", fg: "#fef3c7", ring: "#f59e0b", mono: "KA", icon: "box" },
  "amazon-tr": { bg: "#131921", fg: "#ff9900", ring: "#ff9900", mono: "az", icon: "smile" },
  trendyol: { bg: "#f27a1a", fg: "#ffffff", ring: "#fdba74", mono: "TY", icon: "bag" },
  hepsiburada: { bg: "#ff6000", fg: "#ffffff", ring: "#fb923c", mono: "HB", icon: "box" },
};

function resolveBrand(slug?: string | null, name?: string): Brand {
  if (slug && BRANDS[slug]) return BRANDS[slug];
  const f = fold(name ?? "");
  if (f.includes("amazon")) return BRANDS["amazon-tr"];
  if (f.includes("trendyol")) return BRANDS.trendyol;
  if (f.includes("hepsiburada")) return BRANDS.hepsiburada;
  if (f.includes("kitapyurdu")) return BRANDS.kitapyurdu;
  if (f === "dr" || f.includes("d r") || f.includes("d&r")) return BRANDS.dr;
  if (f.includes("idefix")) return BRANDS.idefix;
  if (f.includes("gerekli")) return BRANDS["gerekli-seyler"];
  if (f.includes("ravza")) return BRANDS["ravza-kitap"];
  if (f.includes("kitapsec")) return BRANDS.kitapsec;
  if (f.includes("istanbul")) return BRANDS["istanbul-kitapcisi"];
  if (f.includes("ambar")) return BRANDS["kitap-ambari"];
  const initials = (name ?? "M")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toLocaleUpperCase("tr-TR") ?? "")
    .join("");
  return { bg: "#44403c", fg: "#faf8f5", ring: "#a8a29e", mono: initials || "M", icon: "bag" };
}

/**
 * Mağaza logoları: harici görsellere bağımlı kalmadan anlık yüklenen,
 * her mağazanın kurumsal renk ve amblemini taşıyan yüksek çözünürlüklü vektör rozeti.
 */
export function StoreLogo({
  slug,
  name,
  size = "md",
}: {
  slug?: string | null;
  name: string;
  size?: "sm" | "md" | "lg";
}) {
  const b = resolveBrand(slug, name);
  const dim = size === "sm" ? "h-6 w-6 text-[9px] rounded-lg" : size === "lg" ? "h-10 w-10 text-xs rounded-xl" : "h-8 w-8 text-[10px] rounded-xl";
  const fontSize = b.mono.length >= 3 ? "text-[8.5px]" : "";

  return (
    <span
      aria-hidden
      title={name}
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden font-extrabold tracking-tight shadow-sm select-none ${dim} ${fontSize}`}
      style={{
        background: `linear-gradient(145deg, ${b.bg}, ${b.bg}dd)`,
        color: b.fg,
        boxShadow: `inset 0 1px 0 rgba(255,255,255,0.28), 0 0 0 1px ${b.ring}55`,
      }}
    >
      <svg viewBox="0 0 32 32" className="pointer-events-none absolute inset-0 h-full w-full opacity-18" fill="none">
        {b.icon === "book" && <path d="M5 7h10a3 3 0 0 1 3 3v15a2 2 0 0 0-2-2H5V7zm22 0H17a3 3 0 0 0-3 3v15a2 2 0 0 1 2-2h11V7z" stroke="currentColor" strokeWidth="2.2" />}
        {b.icon === "star" && <path d="M16 4l3.5 8 8.5 1-6.4 5.7 1.8 8.3L16 22.8 8.6 27l1.8-8.3L4 13l8.5-1z" stroke="currentColor" strokeWidth="2.2" />}
        {b.icon === "box" && <path d="M5 10l11-5 11 5v12l-11 5-11-5V10zm0 0l11 5 11-5m-11 5v12" stroke="currentColor" strokeWidth="2" />}
        {b.icon === "bridge" && <path d="M3 22h26M6 22c2-9 18-9 20 0M11 22v-6m10 6v-6" stroke="currentColor" strokeWidth="2" />}
        {b.icon === "smile" && <path d="M5 20c6 5 16 5 22 0m-3-1l3 1-1 3" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />}
        {(b.icon === "dr" || b.icon === "idefix" || b.icon === "shelf" || b.icon === "bag") && (
          <circle cx="24" cy="8" r="8" stroke="currentColor" strokeWidth="2.4" />
        )}
      </svg>
      <span className="relative z-10 leading-none">{b.mono}</span>
    </span>
  );
}
