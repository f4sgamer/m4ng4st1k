import type { Metadata } from "next";
import Link from "next/link";
import { discoverCatalog, storeCheapestShare } from "@/db/queries";
import { FaqList, LandingSection, RelatedLandings, SeriesCostTable, StoreShareTable } from "@/components/LandingBits";
import { PageHero } from "@/components/PageBand";
import { median, monthYearTr } from "@/lib/landing";
import { breadcrumbLd, faqLd, ldJson, pageMeta } from "@/lib/seo";
import { formatPrice } from "@/lib/text";

export const dynamic = "force-dynamic";
const PATH = "/manga-fiyatlari";

export async function generateMetadata(): Promise<Metadata> {
  const ay = monthYearTr();
  return pageMeta({
    title: `Manga Fiyatları ${ay} — Türkçe Manga Kaç TL?`,
    description: `Güncel Türkçe manga fiyatları (${ay}): bir manga cildi ortalama kaç TL, yayınevlerine göre cilt fiyatları, hangi kitapçının en ucuz olduğu ve popüler serilerin fiyatları. Veriler her gün kitapçılardan otomatik toplanır.`,
    ogTitle: "Manga Fiyatları: Bir Cilt Kaç TL?",
    path: PATH,
    keywords: ["manga fiyatları", "manga kaç tl", "manga fiyatı", "türkçe manga fiyatları", "manga fiyatları 2026", "manga cilt fiyatı", "manga ne kadar"],
  });
}

export default async function MangaPricesPage() {
  const [catalog, stores] = await Promise.all([discoverCatalog(), storeCheapestShare()]);
  const ay = monthYearTr();
  const inStock = catalog.filter((s) => s.inStockCount > 0);
  const avgs = inStock.map((s) => s.avgPrice);
  const totalVols = inStock.reduce((a, s) => a + s.inStockCount, 0);
  const overallAvg = totalVols ? Math.round(inStock.reduce((a, s) => a + s.totalCost, 0) / totalVols) : null;
  const med = median(avgs);
  const minP = inStock.reduce<number | null>((a, s) => (s.minPrice != null && (a == null || s.minPrice < a) ? s.minPrice : a), null);

  const pubMap = new Map<string, { series: number; vols: number; cost: number }>();
  for (const s of inStock) {
    const p = pubMap.get(s.publisher) ?? { series: 0, vols: 0, cost: 0 };
    p.series += 1;
    p.vols += s.inStockCount;
    p.cost += s.totalCost;
    pubMap.set(s.publisher, p);
  }
  const publishers = [...pubMap.entries()]
    .filter(([, p]) => p.vols >= 5)
    .map(([name, p]) => ({ name, ...p, avg: Math.round(p.cost / p.vols) }))
    .sort((a, b) => a.avg - b.avg);
  const popular = [...inStock].sort((a, b) => b.popularity - a.popularity).slice(0, 20);

  const faq = [
    {
      q: "Bir manga cildi kaç TL?",
      a: overallAvg != null
        ? `${ay} itibarıyla Türkiye'de stokta olan Türkçe manga ciltlerinin en ucuz fiyatlarının ortalaması ${formatPrice(overallAvg)}${med != null ? `, seri bazında ortanca cilt fiyatı ${formatPrice(med)}` : ""}. En ucuz cilt ${minP != null ? formatPrice(minP) : "-"}'den başlıyor.`
        : "Güncel ortalama cilt fiyatı bu sayfada her gün yeniden hesaplanır.",
    },
    {
      q: "Hangi yayınevinin mangaları daha ucuz?",
      a: publishers.length
        ? `Cilt başı ortalama en ucuz yayınevleri: ${publishers.slice(0, 3).map((p) => `${p.name} (${formatPrice(p.avg)})`).join(", ")}. Tam liste yukarıdaki tabloda.`
        : "Yayınevi bazında ortalama fiyatlar yukarıdaki tabloda listelenir.",
    },
    {
      q: "Manga fiyatları neden kitapçıdan kitapçıya değişiyor?",
      a: "Yayınevleri bir liste (kapak) fiyatı belirler, ancak her kitapçı kendi indirim oranını uygular ve kampanyalar gün gün değişir. Aynı cilt iki mağaza arasında belirgin fiyat farkıyla satılabilir; bu yüzden almadan önce karşılaştırmak para kazandırır.",
    },
    {
      q: "Manga fiyatları ne zaman artar?",
      a: "Kâğıt ve baskı maliyetleri arttığında yayınevleri liste fiyatlarını günceller; yeni baskılarda fiyat değişebilir. Takip ettiğin ciltler için fiyat alarmı kurarak artış öncesi veya indirim anında haberdar olabilirsin.",
    },
  ];

  const jsonLd = [
    breadcrumbLd([
      { name: "Ana sayfa", path: "/" },
      { name: "Manga fiyatları", path: PATH },
    ]),
    faqLd(faq),
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(jsonLd) }} />
      <PageHero
        tone="gn"
        crumbs={[{ label: "Ana sayfa", href: "/" }, { label: "Manga fiyatları" }]}
        title={`Manga fiyatları — ${ay}`}
        subtitle="Türkçe manga kaç TL? Kitapçılardan her gün toplanan gerçek fiyatlarla güncel özet."
      >
        <dl className="grid max-w-3xl grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ["Ortalama cilt", overallAvg != null ? formatPrice(overallAvg) : "-"],
            ["Ortanca cilt", med != null ? formatPrice(med) : "-"],
            ["En ucuz cilt", minP != null ? formatPrice(minP) : "-"],
            ["Stoktaki cilt", totalVols.toLocaleString("tr-TR")],
          ].map(([k, v]) => (
            <div key={k} className="glass-card p-3">
              <dt className="mag-sm">{k}</dt>
              <dd className="text-lg font-extrabold tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="max-w-3xl text-sm leading-relaxed opacity-90">
          Bu sayfadaki tüm rakamlar, {inStock.length.toLocaleString("tr-TR")} Türkçe manga serisinin stokta olan ciltlerinin kitapçılardaki
          en ucuz fiyatlarından hesaplanır. Tek tek cilt fiyatları için <Link href="/manga" className="underline">seri listesine</Link>, en düşük
          fiyatlı ciltler için <Link href="/en-ucuz-manga" className="underline">en ucuz mangalar</Link> sayfasına bak.
        </p>
      </PageHero>

      {publishers.length > 0 && (
        <LandingSection id="yayinevi-fiyatlari" title="Yayınevlerine göre manga fiyatları" lead="Stoktaki ciltlerin en ucuz fiyatlarına göre cilt başı ortalama.">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] border-collapse text-sm">
              <caption className="sr-only">Yayınevlerine göre ortalama manga cilt fiyatı</caption>
              <thead>
                <tr className="border-b border-[var(--glass-border)] text-left">
                  <th scope="col" className="py-2 pr-3">Yayınevi</th>
                  <th scope="col" className="py-2 pr-3 text-right">Seri</th>
                  <th scope="col" className="py-2 pr-3 text-right">Stoktaki cilt</th>
                  <th scope="col" className="py-2 text-right">Ortalama cilt fiyatı</th>
                </tr>
              </thead>
              <tbody>
                {publishers.map((p) => (
                  <tr key={p.name} className="border-b border-[var(--mag-border)]/40">
                    <td className="py-2 pr-3 font-bold">{p.name}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{p.series}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{p.vols}</td>
                    <td className="py-2 text-right font-extrabold tabular-nums">{formatPrice(p.avg)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mag-sm mt-3">
            Yayınevlerinin tüm serileri için <Link href="/yayinevi" className="underline">yayınevleri</Link> sayfasına bak.
          </p>
        </LandingSection>
      )}

      {stores.length > 0 && (
        <LandingSection id="kitapci-karsilastirma" title="Kitapçılara göre manga fiyatları" lead="Her cilt için en ucuz teklifi hangi mağaza veriyor?" tone="mag-yl">
          <StoreShareTable items={stores} />
        </LandingSection>
      )}

      {popular.length > 0 && (
        <LandingSection id="populer-seri-fiyatlari" title="Popüler manga serilerinin fiyatları" lead="En çok ilgi gören serilerde cilt başı ve toplam maliyet.">
          <SeriesCostTable items={popular} caption="Popüler manga serilerinin fiyatları" />
        </LandingSection>
      )}

      <FaqList items={faq} />
      <RelatedLandings current={PATH} />
    </>
  );
}
