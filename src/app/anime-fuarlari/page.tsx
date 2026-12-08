import type { Metadata } from "next";
import Link from "next/link";
import { countFairNews, listNews, listNewsSources } from "@/db/queries";
import { AdBanner } from "@/components/AdBanner";
import { NewsCardItem } from "@/components/NewsCardItem";
import { PageBand, PageHero } from "@/components/PageBand";
import { getAdSettings } from "@/lib/ads";
import { SITE_URL } from "@/lib/config";
import { pageMeta } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMeta({
  title: "Anime Fuarları ve Etkinlik Haberleri — Festival, Cosplay, Hayran Buluşmaları",
  description:
    "Türkiye'de ve dünyada anime/manga fuarları, Japon kültürü festivalleri, cosplay yarışmaları, mangaka imza günleri ve hayran buluşmalarıyla ilgili Türkçe haberler tek sayfada.",
  path: "/anime-fuarlari",
  keywords: ["anime fuarı", "anime festivali", "manga fuarı", "cosplay yarışması", "comic con", "japon kültür festivali", "anime etkinlikleri"],
});

type Props = { searchParams: Promise<{ sayfa?: string; kaynak?: string }> };

export default async function AnimeFairsPage({ searchParams }: Props) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.sayfa) || 1);
  const source = sp.kaynak?.trim() || null;
  const limit = 18;

  const [{ items, total }, sources, ads, totalAll] = await Promise.all([
    listNews({ page, limit, source, topic: "fuar" }),
    listNewsSources("fuar"),
    getAdSettings(),
    countFairNews(),
  ]);
  const totalPages = Math.max(1, Math.ceil(total / limit));

  const href = (opts: { sayfa?: number; kaynak?: string | null }) => {
    const p = new URLSearchParams();
    const k = opts.kaynak !== undefined ? opts.kaynak : source;
    const s = opts.sayfa ?? 1;
    if (k) p.set("kaynak", k);
    if (s > 1) p.set("sayfa", String(s));
    const qs = p.toString();
    return qs ? `/anime-fuarlari?${qs}` : "/anime-fuarlari";
  };

  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Ana sayfa", item: `${SITE_URL}/` },
      { "@type": "ListItem", position: 2, name: "Manga Haberleri", item: `${SITE_URL}/haberler` },
      { "@type": "ListItem", position: 3, name: "Anime Fuarları", item: `${SITE_URL}/anime-fuarlari` },
    ],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumb).replace(/</g, "\\u003c") }} />

      <PageHero
        tone="pk"
        crumbs={[{ label: "Ana sayfa", href: "/" }, { label: "Haberler", href: "/haberler" }, { label: "Anime Fuarları" }]}
        eyebrow={
          <span className="mag-badge mag-badge-ink">
            <span className="size-2 rounded-full bg-[var(--mag-yellow)]" aria-hidden />
            Animecilerin buluşma noktası · {totalAll} etkinlik haberi
          </span>
        }
        title="Anime Fuarları ve Etkinlikleri"
        subtitle="Anime ve manga fuarları, Japon kültürü festivalleri, cosplay yarışmaları, mangaka imza günleri ve hayran buluşmalarıyla ilgili Türkçe haberler saatlik olarak derlenir."
        actions={
          <>
            <Link href="/fuar-takvimi" className="glass-btn text-xs">
              📅 Kitap ve anime fuarı takvimi
            </Link>
            <Link href="/haberler" className="glass-btn text-xs">
              ← Tüm manga haberleri
            </Link>
          </>
        }
      >
        {sources.length > 1 && (
          <nav aria-label="Haber kaynakları" className="mag-tabs pt-1">
            <Link href={href({ sayfa: 1, kaynak: null })} className={`tab text-xs ${!source ? "tab-on" : ""}`}>
              Tümü ({totalAll})
            </Link>
            {sources.map((src) => (
              <Link
                key={src.source}
                href={href({ sayfa: 1, kaynak: src.source })}
                className={`tab text-xs ${source === src.source ? "tab-on" : ""}`}
              >
                {src.source} ({src.n})
              </Link>
            ))}
          </nav>
        )}
      </PageHero>

      <PageBand tone="wh" innerClassName="space-y-8">
        {!items.length ? (
          <div className="mag-panel p-10 text-center">
            <p className="text-sm text-muted">
              Henüz anime fuarı veya etkinlik haberi yok. Haber kaynakları her saat taranır; yeni bir fuar duyurusu
              çıktığında burada listelenecek.
            </p>
            {source && (
              <Link href="/anime-fuarlari" className="btn-primary mt-4 text-xs">
                Tüm etkinlik haberlerini göster
              </Link>
            )}
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {items.map((n) => (
              <li key={n.id} className="min-w-0">
                <NewsCardItem n={n} />
              </li>
            ))}
          </ul>
        )}

        {ads.enabled && ads.adsenseClient && ads.slotNews && (
          <AdBanner client={ads.adsenseClient} slot={ads.slotNews} />
        )}

        {totalPages > 1 && (
          <nav aria-label="Sayfalar" className="flex items-center justify-center gap-3 pt-2 text-sm">
            {page > 1 && (
              <Link href={href({ sayfa: page - 1 })} className="glass-btn px-4 text-xs">
                ‹ Önceki
              </Link>
            )}
            <span className="mag-badge mag-badge-muted px-3 py-2 text-xs font-extrabold">
              {page} / {totalPages}
            </span>
            {page < totalPages && (
              <Link href={href({ sayfa: page + 1 })} className="glass-btn px-4 text-xs">
                Sonraki ›
              </Link>
            )}
          </nav>
        )}

        <section className="mag-panel space-y-2 p-5 text-xs leading-relaxed text-muted sm:p-6">
          <h2 className="font-display text-base text-[var(--mag-ink,inherit)]">Fuara gitmeden önce</h2>
          <p>
            Etkinlik tarihleri, bilet fiyatları ve konuk listeleri organizatörler tarafından değiştirilebilir. Her haberin
            altındaki kaynak bağlantısından güncel bilgiyi ve etkinliğin resmî duyurusunu kontrol etmeni öneririz.
          </p>
          <p>
            Fuarda imzalatmak ya da cosplay için ilham almak istediğin serileri{" "}
            <Link href="/kesfet" className="book-a">keşfet</Link> sayfasından bulup en ucuz fiyatlarını karşılaştırabilir,
            görüşlerini <Link href="/topluluk" className="book-a">toplulukta</Link> diğer animecilerle paylaşabilirsin.
          </p>
        </section>
      </PageBand>
    </>
  );
}
