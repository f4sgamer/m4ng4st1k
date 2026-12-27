import type { Metadata } from "next";
import Link from "next/link";
import { discoverCatalog } from "@/db/queries";
import { FaqList, LandingSection, RelatedLandings, SeriesCostTable } from "@/components/LandingBits";
import { PageHero } from "@/components/PageBand";
import { SITE_URL } from "@/lib/config";
import { monthYearTr } from "@/lib/landing";
import { breadcrumbLd, faqLd, ldJson, pageMeta } from "@/lib/seo";
import { formatPrice } from "@/lib/text";

export const dynamic = "force-dynamic";
const PATH = "/manga-setleri";

export async function generateMetadata(): Promise<Metadata> {
  const ay = monthYearTr();
  return pageMeta({
    title: `Manga Setleri ve Seri Fiyatları (${ay}) — En Ucuz Manga Seti`,
    description: `Türkçe manga setleri: bir seriyi baştan sona almanın toplam maliyeti, her cildin en ucuz fiyatıyla hesaplanır. Tamamlanmış ve devam eden manga serilerinin set fiyatları, ${ay} güncel.`,
    ogTitle: "Manga Setleri ve Fiyatları",
    path: PATH,
    keywords: ["manga seti", "manga set fiyatları", "en ucuz manga seti", "manga seri seti", "manga takımı", "tam seri manga", "manga kutu seti"],
  });
}

export default async function MangaSetsPage() {
  const catalog = await discoverCatalog();
  const ay = monthYearTr();
  const full = (s: (typeof catalog)[number]) => s.inStockCount === s.volumes;
  const completed = catalog.filter((s) => s.completed && full(s) && s.volumes >= 2).sort((a, b) => a.totalCost - b.totalCost);
  const ongoing = catalog.filter((s) => !s.completed && s.volumes >= 3).sort((a, b) => b.popularity - a.popularity).slice(0, 40);
  const short = completed.filter((s) => s.volumes <= 5);
  const popularFull = [...catalog].filter((s) => s.volumes >= 10).sort((a, b) => b.popularity - a.popularity).slice(0, 5);

  const faq = [
    {
      q: "En ucuz manga seti hangisi?",
      a: completed[0]
        ? `Tamamlanmış ve tüm ciltleri stokta olan seriler içinde şu an en ucuzu ${completed[0].title}: ${completed[0].volumes} cilt toplam ${formatPrice(completed[0].totalCost)}.`
        : "Tamamlanmış serilerin set maliyetleri yukarıdaki tabloda listelenir.",
    },
    {
      q: "Set fiyatı nasıl hesaplanıyor?",
      a: "Serinin her cildi için o an stokta olan en ucuz kitapçı fiyatını toplarız. Bu yüzden toplam, tek bir mağazadan alınan hazır kutu setten genellikle daha ucuzdur; kargo ücreti ayrıca eklenebilir.",
    },
    {
      q: "Popüler uzun serileri tamamlamak kaça mal olur?",
      a: popularFull.length
        ? popularFull.map((s) => `${s.title}: ${s.inStockCount} cilt ${formatPrice(s.totalCost)}`).join("; ") + "."
        : "Seri sayfalarında tüm ciltlerin toplam maliyetini görebilirsin.",
    },
    {
      q: "Kısa ve bitmiş manga serisi önerir misiniz?",
      a: short.length
        ? `5 cilt veya daha kısa, tamamlanmış seriler: ${short.slice(0, 6).map((s) => s.title).join(", ")}. Bütçene göre daha fazla seçenek için Keşfet sayfasını kullan.`
        : "Keşfet sayfasında bütçene ve cilt sayısına göre seri bulabilirsin.",
    },
  ];

  const jsonLd = [
    breadcrumbLd([
      { name: "Ana sayfa", path: "/" },
      { name: "Manga setleri", path: PATH },
    ]),
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: `En ucuza tamamlanan manga setleri (${ay})`,
      numberOfItems: completed.length,
      itemListElement: completed.slice(0, 30).map((s, i) => ({ "@type": "ListItem", position: i + 1, name: s.title, url: `${SITE_URL}/seri/${s.slug}` })),
    },
    faqLd(faq),
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(jsonLd) }} />
      <PageHero
        tone="bu"
        crumbs={[{ label: "Ana sayfa", href: "/" }, { label: "Manga setleri" }]}
        title={`Manga setleri ve seri fiyatları — ${ay}`}
        subtitle="Bir manga serisini baştan sona almanın toplam maliyeti, her cildin en ucuz fiyatıyla."
      >
        <p className="max-w-3xl text-sm leading-relaxed opacity-90">
          Manga seti almak istiyorsan, ciltleri ayrı ayrı en ucuz kitapçıdan toplamak çoğu zaman hazır setten daha uygundur. Aşağıdaki
          tablolar her serinin bugünkü en düşük fiyatlarla toplam maliyetini gösterir. Bütçe ve türe göre filtrelemek için{" "}
          <Link href="/kesfet" className="underline">Keşfet</Link> sayfasını kullan.
        </p>
      </PageHero>

      {completed.length > 0 && (
        <LandingSection
          id="tamamlanmis-setler"
          title="Tamamlanmış manga serileri: en ucuzdan pahalıya"
          lead="Tüm ciltleri şu an stokta olan bitmiş seriler."
        >
          <SeriesCostTable items={completed.slice(0, 60)} caption="Tamamlanmış manga serilerinin set fiyatları" />
        </LandingSection>
      )}

      {ongoing.length > 0 && (
        <LandingSection
          id="devam-eden-seriler"
          title="Popüler devam eden serilerin güncel set maliyeti"
          lead="Türkiye'de yayını süren serilerde şu ana kadar çıkan ciltlerin toplamı."
          tone="mag-yl"
        >
          <SeriesCostTable items={ongoing} caption="Devam eden manga serilerinin set fiyatları" />
        </LandingSection>
      )}

      <FaqList items={faq} />
      <RelatedLandings current={PATH} />
    </>
  );
}
