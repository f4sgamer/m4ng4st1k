import type { Metadata } from "next";
import Link from "next/link";
import { bestDiscounts, cheapestVolumes, discoverCatalog, storeCheapestShare } from "@/db/queries";
import { FaqList, LandingSection, RelatedLandings, SeriesCostTable, StoreShareTable, VolumeGrid } from "@/components/LandingBits";
import { PageHero } from "@/components/PageBand";
import { SITE_URL } from "@/lib/config";
import { monthYearTr } from "@/lib/landing";
import { breadcrumbLd, faqLd, ldJson, pageMeta } from "@/lib/seo";
import { formatPrice, volumeName } from "@/lib/text";

export const dynamic = "force-dynamic";
const PATH = "/en-ucuz-manga";

export async function generateMetadata(): Promise<Metadata> {
  const ay = monthYearTr();
  return pageMeta({
    title: `En Ucuz Manga Fiyatları (${ay}) — En Uygun Türkçe Mangalar`,
    description: `${ay} en ucuz ve en uygun fiyatlı Türkçe mangalar: tüm kitapçılardaki fiyatları her gün karşılaştırıyoruz. En ucuz manga ciltleri, en ucuza tamamlanan seriler, cilt başı en uygun mangalar ve hangi kitapçının en ucuz olduğu.`,
    ogTitle: "En Ucuz Mangalar",
    path: PATH,
    keywords: [
      "en ucuz manga", "en uygun manga", "ucuz manga", "uygun fiyatlı manga", "en ucuz manga nereden alınır",
      "ucuz manga sitesi", "en ucuz manga kitapları", "ucuz türkçe manga", "manga en ucuz", "en ucuz manga seti",
    ],
  });
}

export default async function CheapestMangaPage() {
  const [cheap, catalog, stores, drops] = await Promise.all([cheapestVolumes(24), discoverCatalog(), storeCheapestShare(), bestDiscounts(12)]);
  const ay = monthYearTr();
  const completeSets = catalog
    .filter((s) => s.completed && s.inStockCount === s.volumes && s.volumes >= 2)
    .sort((a, b) => a.totalCost - b.totalCost)
    .slice(0, 15);
  const perVolume = catalog
    .filter((s) => s.inStockCount >= 5)
    .sort((a, b) => a.avgPrice - b.avgPrice)
    .slice(0, 15);
  const topStore = stores[0];
  const first = cheap[0];

  const faq = [
    {
      q: "En ucuz manga nereden alınır?",
      a: `Tek bir kitapçı her zaman en ucuz değildir; fiyatlar cilde ve güne göre değişir. Mangastik, Türkiye'deki kitapçıların manga fiyatlarını her gün tarar.${topStore ? ` Şu an en çok ciltte en ucuz teklifi ${topStore.store} veriyor (${topStore.wins.toLocaleString("tr-TR")} cilt).` : ""} Almak istediğin cildin sayfasında tüm mağazaların fiyatını yan yana görebilirsin.`,
    },
    {
      q: "Şu an en ucuz Türkçe manga hangisi?",
      a: first?.price != null
        ? `Bugün stokta olan en ucuz cilt ${volumeName(first.seriesTitle, first.number, first.label)}: ${formatPrice(first.price)}${first.store ? ` (${first.store})` : ""}. Liste her gün kendiliğinden güncellenir.`
        : "Liste her gün kitapçı fiyatlarına göre kendiliğinden güncellenir.",
    },
    {
      q: "En uygun fiyatlı manga serisi hangisi?",
      a: completeSets[0]
        ? `Tamamlanmış seriler içinde şu an en ucuza bitirilebilen ${completeSets[0].title}: ${completeSets[0].volumes} cilt toplam ${formatPrice(completeSets[0].totalCost)}. Cilt başı en uygun seriler için yukarıdaki tabloya bak.`
        : "Cilt başı ortalama fiyata göre en uygun seriler yukarıdaki tabloda listelenir.",
    },
    {
      q: "Manga alırken nasıl daha ucuza gelir?",
      a: "Kargo ücretini de hesaba kat (bazı mağazalar belirli tutarın üstünde ücretsiz gönderir), birden fazla cildi aynı mağazadan al, fiyat alarmı kur ve fiyatı gerçekten düşen ciltleri takip et. Mangastik'te bir cilde alarm kurarsan fiyatı düştüğünde e-posta alırsın.",
    },
    {
      q: "Fiyatlar ne sıklıkla güncelleniyor?",
      a: "Kitapçı fiyatları ve stok durumları gün içinde birkaç kez otomatik taranır. Gösterilen fiyat, o an stokta olan en düşük tekliftir; satın almadan önce mağaza sayfasında son fiyatı kontrol etmeni öneririz.",
    },
  ];

  const jsonLd = [
    breadcrumbLd([
      { name: "Ana sayfa", path: "/" },
      { name: "En ucuz mangalar", path: PATH },
    ]),
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: `En ucuz mangalar (${ay})`,
      numberOfItems: cheap.length,
      itemListElement: cheap.map((v, i) => ({ "@type": "ListItem", position: i + 1, name: volumeName(v.seriesTitle, v.number, v.label), url: `${SITE_URL}/manga/${v.slug}` })),
    },
    faqLd(faq),
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(jsonLd) }} />
      <PageHero
        tone="yl"
        crumbs={[{ label: "Ana sayfa", href: "/" }, { label: "En ucuz mangalar" }]}
        title={`En ucuz manga fiyatları — ${ay}`}
        subtitle="Türkiye'deki kitapçılarda en ucuz ve en uygun fiyatlı Türkçe mangalar. Fiyatlar her gün otomatik karşılaştırılır."
      >
        <p className="max-w-3xl text-sm leading-relaxed opacity-90">
          Ucuz manga arıyorsan doğru yerdesin: Mangastik, Türkçe yayımlanan tüm manga ciltlerinin fiyatını kitapçılar arasında
          karşılaştırır ve her cilt için o an stokta olan <strong>en ucuz teklifi</strong> gösterir. Aşağıda bugün en ucuza satılan
          ciltleri, baştan sona en ucuza tamamlanan serileri, cilt başı en uygun mangaları ve hangi kitapçının kaç ciltte en ucuz
          olduğunu bulabilirsin. Belirli bir seri için <Link href="/manga" className="underline">tüm seriler listesine</Link> göz at.
        </p>
      </PageHero>

      {cheap.length > 0 && (
        <LandingSection
          id="en-ucuz-ciltler"
          title="Şu an en ucuz manga ciltleri"
          lead="Stokta olan en düşük fiyatlı Türkçe manga ciltleri (her seriden bir cilt)."
          more={{ href: "/ara?sirala=ucuz&stok=1", label: "Tümünü fiyata göre sırala" }}
          tone="mag-pk"
        >
          <VolumeGrid items={cheap} />
        </LandingSection>
      )}

      {completeSets.length > 0 && (
        <LandingSection
          id="en-ucuza-tamamla"
          title="En ucuza tamamlanan manga serileri"
          lead="Tamamlanmış ve tüm ciltleri stokta olan seriler; her cildin en ucuz fiyatıyla toplam maliyet."
          more={{ href: "/manga-setleri", label: "Tüm manga setleri" }}
        >
          <SeriesCostTable items={completeSets} caption="En ucuza tamamlanan manga serileri" />
        </LandingSection>
      )}

      {perVolume.length > 0 && (
        <LandingSection
          id="cilt-basi-en-uygun"
          title="Cilt başına en uygun fiyatlı mangalar"
          lead="En az 5 cildi stokta olan seriler arasında cilt başı ortalama fiyatı en düşük olanlar."
          more={{ href: "/manga-fiyatlari", label: "Manga fiyatları rehberi" }}
          tone="mag-yl"
        >
          <SeriesCostTable items={perVolume} caption="Cilt başına en uygun fiyatlı manga serileri" />
        </LandingSection>
      )}

      {stores.length > 0 && (
        <LandingSection
          id="en-ucuz-kitapci"
          title="Hangi kitapçı mangada en ucuz?"
          lead="Stoktaki her cilt için en ucuz teklifi hangi mağazanın verdiğini sayıyoruz."
        >
          <StoreShareTable items={stores} />
        </LandingSection>
      )}

      {drops.length > 0 && (
        <LandingSection
          id="indirimdeki-mangalar"
          title="Fiyatı düşen mangalar"
          lead="Fiyat geçmişine göre gerçekten ucuzlayan ciltler."
          more={{ href: "/indirimli-manga", label: "Tüm indirimli mangalar" }}
          tone="mag-pk"
        >
          <VolumeGrid items={drops} listDiscount />
        </LandingSection>
      )}

      <FaqList items={faq} />
      <RelatedLandings current={PATH} />
    </>
  );
}
