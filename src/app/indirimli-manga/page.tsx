import type { Metadata } from "next";
import Link from "next/link";
import { bestDiscounts } from "@/db/queries";
import { FaqList, LandingSection, RelatedLandings, VolumeGrid } from "@/components/LandingBits";
import { PageHero } from "@/components/PageBand";
import { SITE_URL } from "@/lib/config";
import { monthYearTr } from "@/lib/landing";
import { breadcrumbLd, faqLd, ldJson, pageMeta } from "@/lib/seo";
import { formatPrice, volumeName } from "@/lib/text";

export const dynamic = "force-dynamic";
const PATH = "/indirimli-manga";

export async function generateMetadata(): Promise<Metadata> {
  const ay = monthYearTr();
  return pageMeta({
    title: `İndirimli Mangalar (${ay}) — Manga İndirimleri ve Kampanyalar`,
    description: `${ay} indirimli Türkçe mangalar: fiyat geçmişine göre gerçekten ucuzlayan ve liste fiyatının altında satılan manga ciltleri. Manga indirimlerini ve kampanyalarını tüm kitapçılarda her gün takip ediyoruz.`,
    path: PATH,
    keywords: ["indirimli manga", "manga indirim", "manga kampanya", "manga indirimleri", "indirimdeki mangalar", "ucuz manga", "manga fırsatları"],
  });
}

export default async function DiscountMangaPage() {
  const drops = await bestDiscounts(48);
  const ay = monthYearTr();
  const pct = (v: (typeof drops)[number]) =>
    Math.max(v.realDropPct ?? 0, v.listPrice && v.price != null && v.listPrice > v.price ? Math.round((1 - v.price / v.listPrice) * 100) : 0);
  const top = drops[0];

  const faq = [
    {
      q: "Mangastik'teki indirimler gerçek mi?",
      a: "Evet. Her cildin fiyat geçmişini tutuyoruz; bir cildi yalnızca son 24 saatte ya da son 90 günde gerçekten daha pahalıya satıldıysa veya liste fiyatının altındaysa indirimli sayıyoruz. Önce fiyatı artırıp sonra 'indirim' gösterilen sahte kampanyaları böylece ayıklıyoruz.",
    },
    {
      q: "Bugünün en büyük manga indirimi hangisi?",
      a: top?.price != null
        ? `Şu an en büyük indirim ${volumeName(top.seriesTitle, top.number, top.label)} cildinde: %${pct(top)} indirimle ${formatPrice(top.price)}${top.store ? ` (${top.store})` : ""}.`
        : "Liste her gün kitapçı fiyatlarına göre kendiliğinden güncellenir.",
    },
    {
      q: "Manga kampanyalarını nasıl kaçırmam?",
      a: "Takip ettiğin ciltlere fiyat alarmı kur: fiyat düştüğünde ya da cilt yeniden stoğa girdiğinde sana e-posta gönderelim. Bu sayfa da her gün güncellenir.",
    },
    {
      q: "Manga indirimleri en çok ne zaman olur?",
      a: "Kitapçılar genellikle Kasım indirimleri (Efsane Kasım, Black Friday), yılbaşı, kitap fuarı dönemleri ve okul açılışı civarında kampanya yapar. Ancak tekil cilt indirimleri yıl boyunca her gün değişebildiği için fiyatı düzenli kontrol etmek en garantisidir.",
    },
  ];

  const jsonLd = [
    breadcrumbLd([
      { name: "Ana sayfa", path: "/" },
      { name: "İndirimli mangalar", path: PATH },
    ]),
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: `İndirimli mangalar (${ay})`,
      numberOfItems: drops.length,
      itemListElement: drops.map((v, i) => ({ "@type": "ListItem", position: i + 1, name: volumeName(v.seriesTitle, v.number, v.label), url: `${SITE_URL}/manga/${v.slug}` })),
    },
    faqLd(faq),
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(jsonLd) }} />
      <PageHero
        tone="pk"
        crumbs={[{ label: "Ana sayfa", href: "/" }, { label: "İndirimli mangalar" }]}
        title={`İndirimli mangalar — ${ay}`}
        subtitle="Fiyatı gerçekten düşen ve liste fiyatının altında satılan Türkçe manga ciltleri."
      >
        <p className="max-w-3xl text-sm leading-relaxed opacity-90">
          Manga indirimlerini tek tek mağaza gezmeden gör: tüm kitapçılardaki fiyatları her gün tarıyor, fiyat geçmişine göre
          <strong> gerçekten ucuzlayan</strong> ciltleri listeliyoruz. Sadece en düşük fiyatı arıyorsan{" "}
          <Link href="/en-ucuz-manga" className="underline">en ucuz mangalar</Link> sayfasına bak.
        </p>
      </PageHero>

      <LandingSection
        id="indirimdeki-ciltler"
        title="İndirimdeki manga ciltleri"
        lead="İndirim oranına göre sıralı; önce her seriden bir cilt."
        more={{ href: "/ara?dip=1", label: "Filtreleyerek ara" }}
        tone="mag-pk"
      >
        {drops.length > 0 ? <VolumeGrid items={drops} /> : <p className="text-sm">Şu an doğrulanmış bir indirim yok; liste her gün güncellenir.</p>}
      </LandingSection>

      <FaqList items={faq} />
      <RelatedLandings current={PATH} />
    </>
  );
}
