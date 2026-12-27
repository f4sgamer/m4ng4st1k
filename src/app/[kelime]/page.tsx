import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  animeResumeSeries,
  cheapestVolumes,
  discoverCatalog,
  firstVolumes,
  getSeries,
  listGenres,
  listPublishers,
  newest,
  popularInStock,
  preorderVolumes,
  priceBandCounts,
  seriesVolumes,
  storeBestVolumes,
  storeCheapestShare,
  storeProfile,
  type CuratedSeries,
  type VolumeCard,
} from "@/db/queries";
import {
  FaqList,
  KeywordLinks,
  LandingSection,
  ProseSection,
  RankedSeriesList,
  RelatedLandings,
  SeriesCostTable,
  StoreShareTable,
  VolumeGrid,
} from "@/components/LandingBits";
import { PageHero, type BandTone } from "@/components/PageBand";
import { cachedDiscoverCatalog } from "@/db/cached";
import { SITE_URL } from "@/lib/config";
import { countsSeries, inGenre, inTheme, keywordIndexable, publisherGuide } from "@/lib/index-policy";
import { median, monthYearTr } from "@/lib/landing";
import { GUIDES } from "@/lib/seo-guides";
import { keywordBySlug, SEO_KEYWORDS, siblingKeywords, type KwKind, type SeoKeyword } from "@/lib/seo-keywords";
import type { OgBanner } from "@/lib/og-banners";
import { breadcrumbLd, faqLd, ldJson, pageMeta } from "@/lib/seo";
import { formatPrice, volumeName } from "@/lib/text";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ kelime: string }> };

/** Yalnızca listede olan ve kendi özel sayfası bulunmayan anahtar kelimeler bu şablonla çizilir. */
const find = (slug: string) => {
  const k = keywordBySlug(slug);
  return k && k.kind.t !== "existing" ? k : undefined;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const k = find((await params).kelime);
  if (!k) return { title: "Bulunamadı" };
  const noindex = countsSeries(k.kind) && !keywordIndexable(k, await cachedDiscoverCatalog());
  return pageMeta({ title: k.title, description: k.description, path: `/${k.slug}`, banner: KIND_BANNER[k.kind.t] ?? "manga-rehberi", keywords: [k.keyword, ...k.also], noindex });
}

/** Anahtar kelime sayfasının konusuna en yakın paylaşım kartı. */
const KIND_BANNER: Partial<Record<KwKind["t"], OgBanner>> = {
  where: "en-ucuz-manga", buy: "en-ucuz-manga", store: "en-ucuz-manga", budget: "en-ucuz-manga",
  priceBands: "manga-fiyatlari", howMuch: "manga-fiyatlari",
  catalog: "manga", series: "manga", short: "manga", long: "manga", completed: "manga", single: "manga",
  popularSets: "manga-setleri", new: "takvim", upcoming: "takvim",
  gift: "kesfet", firstVolumes: "kesfet", best: "kesfet", beginner: "kesfet", kids: "kesfet", anime: "kesfet",
  byGenre: "kesfet", genre: "kesfet", theme: "kesfet", publisher: "yayinevi", publishers: "yayinevi",
};

type Built = {
  body: React.ReactNode;
  faq: { q: string; a: string }[];
  list?: { name: string; url: string }[];
  tone?: BandTone;
};

const byPop = (a: CuratedSeries, b: CuratedSeries) => b.popularity - a.popularity;
const seriesItems = (xs: CuratedSeries[]) => xs.map((s) => ({ name: s.title, url: `${SITE_URL}/seri/${s.slug}` }));
const volumeItems = (xs: VolumeCard[]) => xs.map((v) => ({ name: volumeName(v.seriesTitle, v.number, v.label), url: `${SITE_URL}/manga/${v.slug}` }));
const fullStock = (s: CuratedSeries) => s.inStockCount >= s.volumes;
const names = (xs: CuratedSeries[], n = 5) => xs.slice(0, n).map((s) => s.title).join(", ");

/** Aynı seriden en fazla `per` cilt. */
function perSeries(xs: VolumeCard[], per: number, limit: number) {
  const n = new Map<string, number>();
  const out: VolumeCard[] = [];
  for (const v of xs) {
    const c = n.get(v.seriesSlug) ?? 0;
    if (c >= per) continue;
    n.set(v.seriesSlug, c + 1);
    out.push(v);
    if (out.length >= limit) break;
  }
  return out;
}

async function build(k: SeoKeyword, kind: KwKind): Promise<Built> {
  const ay = monthYearTr();
  switch (kind.t) {
    case "where": {
      const [stores, cheap] = await Promise.all([storeCheapestShare(), cheapestVolumes(12)]);
      const top = stores[0];
      return {
        body: (
          <>
            <LandingSection id="kitapci" title="Hangi kitapçı kaç ciltte en ucuz?" lead="Stoktaki her Türkçe manga cildi için en ucuz teklifi veren mağazayı sayıyoruz.">
              <StoreShareTable items={stores} />
            </LandingSection>
            <LandingSection id="ucuz" title="Şu an en ucuza satılan ciltler" more={{ href: "/en-ucuz-manga", label: "En ucuz mangalar" }} tone="mag-pk">
              <VolumeGrid items={cheap} />
            </LandingSection>
          </>
        ),
        faq: [
          { q: "En ucuz manga hangi kitapçıda?", a: top ? `${ay} itibarıyla en çok ciltte en ucuz teklifi ${top.store} veriyor (${top.wins.toLocaleString("tr-TR")} cilt). Ancak cilt bazında fark büyük; almak istediğin cildin sayfasında tüm mağazaları karşılaştır.` : "Cilt sayfalarında tüm mağazaların fiyatlarını yan yana görebilirsin." },
          { q: "Kargo dahil en ucuz manga nasıl bulunur?", a: "Her cilt sayfasında kargo ücreti eklenmiş toplam fiyatı da gösteriyoruz. Birden fazla cilt alacaksan ücretsiz kargo sınırını geçmek için aynı mağazadan almak daha ucuz olabilir." },
          { q: "İkinci el manga daha mı ucuz?", a: "Genellikle evet, ama yeni cilt kampanyaları bazen ikinci el fiyatına yaklaşır. Önce yeni fiyatı karşılaştırmanı öneririz." },
        ],
        list: volumeItems(cheap),
      };
    }
    case "priceBands": {
      const bands = [
        { label: "150 TL altı", min: "0", max: "150" },
        { label: "150–200 TL", min: "150", max: "200" },
        { label: "200–250 TL", min: "200", max: "250" },
        { label: "250 TL ve üzeri", min: "250", max: "" },
      ];
      const [counts, ...lists] = await Promise.all([
        priceBandCounts(),
        ...bands.map((b) => popularInStock({ min: Number(b.min) * 100, ...(b.max && { max: Number(b.max) * 100 }), limit: 12 })),
      ]);
      const nums = [counts.le150, counts.b150, counts.b200, counts.gt250];
      const res = bands.map((_, i) => ({ total: nums[i], items: lists[i] }));
      return {
        body: (
          <>
            <LandingSection id="dagilim" title="Fiyat aralıklarına göre stoktaki manga ciltleri">
              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {bands.map((b, i) => (
                  <div key={b.label} className="glass-card p-3">
                    <dt className="mag-sm">{b.label}</dt>
                    <dd className="text-lg font-extrabold tabular-nums">{res[i].total.toLocaleString("tr-TR")} cilt</dd>
                  </div>
                ))}
              </dl>
            </LandingSection>
            {bands.map((b, i) =>
              res[i].items.length ? (
                <LandingSection
                  key={b.label}
                  id={`aralik-${i}`}
                  title={`${b.label} manga kitapları`}
                  more={{ href: `/ara?stok=1&min=${b.min}${b.max ? `&max=${b.max}` : ""}`, label: "Tümünü gör" }}
                  tone={i % 2 ? "mag-yl" : ""}
                >
                  <VolumeGrid items={res[i].items} />
                </LandingSection>
              ) : null,
            )}
          </>
        ),
        faq: [
          { q: "Manga kitapları ortalama kaç TL?", a: `Stoktaki ciltlerin ${res[0].total + res[1].total} tanesi 200 TL ve altında. Ayrıntılı ortalamalar için manga fiyatları sayfasına bakabilirsin.` },
          { q: "Neden bazı mangalar daha pahalı?", a: "Sayfa sayısı, renkli sayfa, büyük boy (deluxe) veya sert kapak baskı ve ithal kâğıt fiyatı artırır. Aynı cilt farklı kitapçılarda da farklı indirimle satılır." },
        ],
      };
    }
    case "catalog": {
      const [all, pubs] = await Promise.all([discoverCatalog(), listPublishers()]);
      const blocks = pubs
        .map((p) => ({ p, xs: all.filter((s) => s.publisher === p.name).sort(byPop) }))
        .filter((b) => b.xs.length >= 5)
        .slice(0, 10);
      const single = all.filter((s) => s.volumes === 1).length;
      const done = all.filter((s) => s.completed).length;
      const vols = all.reduce((a, s) => a + s.inStockCount, 0);
      return {
        body: (
          <>
            <LandingSection id="ozet" title="Türkçe manga kitapları bir bakışta" more={{ href: "/manga", label: `Tüm ${all.length} seri` }}>
              <p className="max-w-3xl text-[15px] leading-relaxed">
                Şu an {all.length.toLocaleString("tr-TR")} serinin {vols.toLocaleString("tr-TR")} cildi stokta. Serilerin {done.toLocaleString("tr-TR")} tanesi tamamlanmış, {single.toLocaleString("tr-TR")} tanesi tek ciltlik.
                {blocks[0] && ` En çok seriyi satışta tutan yayınevlerinden ${blocks[0].p.name} ${blocks[0].xs.length} seriyle öne çıkıyor.`} Aşağıda her yayınevinin en çok ilgi gören serilerini ve şu anki fiyatlarını bulabilirsin.
              </p>
            </LandingSection>
            {blocks.map((b, i) => {
              const page = publisherGuide(b.p.slug);
              return (
                <LandingSection key={b.p.slug} id={`yayinevi-${b.p.slug}`} title={`${b.p.name} manga kitapları`} more={{ href: page ? `/${page.slug}` : `/yayinevi/${b.p.slug}`, label: `Tüm ${b.xs.length} seri` }} tone={i % 2 ? "" : "mag-yl"}>
                  <SeriesCostTable items={b.xs.slice(0, 6)} caption={`${b.p.name} manga kitapları ve fiyatları`} />
                </LandingSection>
              );
            })}
          </>
        ),
        faq: [
          { q: "Türkçe kaç manga serisi var?", a: `Şu an kitapçılarda ${all.length} Türkçe manga serisinin en az bir cildi satışta.` },
          { q: "En çok manga kitabı hangi yayınevinden çıkıyor?", a: blocks.length ? `Satıştaki seri sayısına göre: ${[...blocks].sort((a, b) => b.xs.length - a.xs.length).slice(0, 4).map((b) => `${b.p.name} (${b.xs.length})`).join(", ")}.` : "Yayınevi listesi her gün güncellenir." },
          { q: "Tek ciltlik manga kitabı var mı?", a: `Evet, satışta ${single} tek ciltlik manga var. Tam liste için tek ciltlik mangalar sayfasına bak.` },
        ],
        list: seriesItems(blocks.flatMap((b) => b.xs.slice(0, 6))),
      };
    }
    case "best": {
      const all = (await discoverCatalog()).sort(byPop);
      const top = all.slice(0, 30);
      return {
        body: (
          <LandingSection id="liste" title={`En iyi mangalar listesi (${ay})`} more={{ href: "/manga", label: `Tüm ${all.length} seri` }}>
            <RankedSeriesList items={top} />
          </LandingSection>
        ),
        faq: [
          { q: "En iyi manga hangisi?", a: `Türkiye'de şu an en çok ilgi gören seriler: ${names(top)}. Sıralama okur ilgisine göre her gün güncellenir.` },
          { q: "Türkçe kaç manga serisi var?", a: `Şu an kitapçılarda ${all.length} Türkçe manga serisinin en az bir cildi satışta.` },
          { q: "Hangi manga ile başlamalıyım?", a: "Yeni başlıyorsan çok uzun olmayan ve tamamlanmış bir seri seç. Yeni başlayanlar için manga önerileri sayfamıza göz at." },
        ],
        list: seriesItems(top),
      };
    }
    case "popularSets": {
      const top = (await discoverCatalog()).filter((s) => s.volumes >= 3).sort(byPop).slice(0, 30);
      return {
        body: (
          <LandingSection id="setler" title="Popüler manga serilerinin set fiyatları" more={{ href: "/manga-setleri", label: "Tamamlanmış setler" }}>
            <SeriesCostTable items={top} caption="Popüler manga serilerinin set fiyatları" />
          </LandingSection>
        ),
        faq: [
          { q: "Manga kitap seti mi almalı, ciltleri tek tek mi?", a: "Kutu setler bazen ek hediyelerle gelir, ama çoğu zaman ciltleri ayrı ayrı en ucuz kitapçıdan almak daha ucuzdur. Tablo bu yöntemle toplam maliyeti gösterir." },
          { q: "En popüler manga setinin fiyatı ne kadar?", a: top[0] ? `${top[0].title}: ${top[0].inStockCount} cilt toplam ${formatPrice(top[0].totalCost)} (her cildin en ucuz fiyatıyla).` : "Tabloda her serinin güncel set maliyeti yer alıyor." },
        ],
        list: seriesItems(top),
      };
    }
    case "budget": {
      const [counts, items] = await Promise.all([priceBandCounts(), popularInStock({ max: kind.max, per: 2, limit: 24 })]);
      const r = { total: counts.le150 };
      return {
        body: (
          <LandingSection id="liste" title={`${formatPrice(kind.max)} altındaki mangalar`} lead={`Şu an bu fiyata satılan ${r.total.toLocaleString("tr-TR")} cilt var.`} more={{ href: `/ara?stok=1&max=${kind.max / 100}&sirala=ucuz`, label: "Tümünü fiyata göre gör" }} tone="mag-pk">
            <VolumeGrid items={items} />
          </LandingSection>
        ),
        faq: [
          { q: "150 TL altında manga bulunur mu?", a: `Evet, şu an ${r.total.toLocaleString("tr-TR")} cilt bu fiyatın altında satılıyor. Liste kitapçı indirimlerine göre her gün değişir.` },
          { q: "Ucuz manga almanın en iyi yolu ne?", a: "Fiyat alarmı kur, gerçek indirimleri takip et ve kargo bedava sınırını geçecek şekilde aynı mağazadan birkaç cilt al." },
        ],
        list: volumeItems(items),
      };
    }
    case "buy": {
      const items = await popularInStock({ limit: 24 });
      return {
        body: (
          <LandingSection id="liste" title="En popüler Türkçe mangalar ve en ucuz teklifleri" more={{ href: "/ara?stok=1", label: "Tüm stoktaki ciltler" }}>
            <VolumeGrid items={items} />
          </LandingSection>
        ),
        faq: [
          { q: "Türkçe manga nereden satın alınır?", a: "D&R, Kitapyurdu, idefix, Kitapseç gibi kitapçılar ve yayınevlerinin kendi mağazaları Türkçe manga satar. Mangastik bunların fiyatlarını karşılaştırır; cilde tıklayıp en ucuz mağazaya gidebilirsin." },
          { q: "Online manga almak güvenli mi?", a: "Bilinen kitapçılardan almak güvenlidir. Mangastik yalnızca bilinen mağazaların fiyatlarını listeler; ödeme mağazanın kendi sitesinde yapılır." },
        ],
        list: volumeItems(items),
      };
    }
    case "new": {
      const items = await newest(36);
      return {
        body: (
          <LandingSection id="liste" title={`Yeni çıkan mangalar — ${ay}`} more={{ href: "/takvim", label: "Çıkış takvimi" }} tone="mag-yl">
            <VolumeGrid items={items} />
          </LandingSection>
        ),
        faq: [
          { q: "Bu ay hangi mangalar çıktı?", a: items.length ? `Son çıkanlardan bazıları: ${items.slice(0, 5).map((v) => volumeName(v.seriesTitle, v.number, v.label)).join(", ")}.` : "Liste her gün güncellenir." },
          { q: "Yeni cilt çıkınca nasıl haberdar olurum?", a: "Seriyi kitaplığına ekleyip takip edersen yeni cilt çıktığında bildirim alırsın." },
        ],
        list: volumeItems(items),
      };
    }
    case "upcoming": {
      const items = await preorderVolumes(36);
      return {
        body: (
          <LandingSection id="liste" title="Yakında çıkacak ve ön siparişteki mangalar" more={{ href: "/takvim", label: "Aylık takvim" }} tone="mag-yl">
            {items.length ? <VolumeGrid items={items} /> : <p className="text-sm">Şu an ön siparişte cilt yok; takvim her gün güncellenir.</p>}
          </LandingSection>
        ),
        faq: [
          { q: "Manga çıkış tarihleri nereden öğrenilir?", a: "Yayınevleri yeni ciltleri genellikle birkaç hafta önce ön siparişe açar. Mangastik bu tarihleri kitapçılardan toplar ve çıkış takviminde gösterir." },
          { q: "Ön sipariş vermek daha mı ucuz?", a: "Bazı kitapçılar ön siparişte indirim yapar, bazıları yapmaz. Cilt sayfasında mağazaların ön sipariş fiyatlarını karşılaştırabilirsin." },
        ],
        list: volumeItems(items),
      };
    }
    case "howMuch": {
      const all = await discoverCatalog();
      const totalVols = all.reduce((a, s) => a + s.inStockCount, 0);
      const avg = totalVols ? Math.round(all.reduce((a, s) => a + s.totalCost, 0) / totalVols) : null;
      const med = median(all.map((s) => s.avgPrice));
      const top = [...all].sort(byPop).slice(0, 25);
      return {
        body: (
          <>
            <LandingSection id="ozet" title="Bir manga cildi ortalama kaç TL?">
              <dl className="grid max-w-2xl grid-cols-2 gap-3 sm:grid-cols-3">
                {[
                  ["Ortalama cilt", avg != null ? formatPrice(avg) : "-"],
                  ["Ortanca cilt", med != null ? formatPrice(med) : "-"],
                  ["Stoktaki cilt", totalVols.toLocaleString("tr-TR")],
                ].map(([a, b]) => (
                  <div key={a} className="glass-card p-3">
                    <dt className="mag-sm">{a}</dt>
                    <dd className="text-lg font-extrabold tabular-nums">{b}</dd>
                  </div>
                ))}
              </dl>
            </LandingSection>
            <LandingSection id="populer" title="Popüler serilerde cilt fiyatları" tone="mag-yl" more={{ href: "/manga-fiyatlari", label: "Ayrıntılı fiyat raporu" }}>
              <SeriesCostTable items={top} caption="Popüler serilerde cilt fiyatları" />
            </LandingSection>
          </>
        ),
        faq: [
          { q: "Manga kaç TL?", a: avg != null ? `${ay} itibarıyla stoktaki Türkçe manga ciltlerinin en ucuz fiyatlarının ortalaması ${formatPrice(avg)}.` : "Ortalama fiyat her gün yeniden hesaplanır." },
          { q: "En ucuz manga kaç TL?", a: "Kampanyalarda bazı ciltler 100 TL'nin altına düşebiliyor. Güncel en ucuz ciltler için en ucuz mangalar sayfasına bak." },
        ],
        list: seriesItems(top),
      };
    }
    case "gift": {
      const all = await discoverCatalog();
      const top = all.filter((s) => s.completed && fullStock(s) && s.volumes <= 6).sort(byPop).slice(0, 20);
      const firsts = await firstVolumes(12);
      return {
        body: (
          <>
            <LandingSection id="setler" title="Hediye için kısa ve bitmiş seriler" lead="6 cilt ve altı, tamamı stokta olan tamamlanmış seriler.">
              <RankedSeriesList items={top} />
            </LandingSection>
            <LandingSection id="ilk" title="Tek cilt hediye: popüler serilerin 1. ciltleri" tone="mag-pk">
              <VolumeGrid items={firsts} />
            </LandingSection>
          </>
        ),
        faq: [
          { q: "Manga sevene ne hediye alınır?", a: `Kısa ve bitmiş bir seri en güvenli seçimdir: ${names(top, 4)}. Kişinin okuduğu seriyi biliyorsan, sıradaki cildi hediye etmek de iyi fikir.` },
          { q: "Hediyelik manga seti kaç TL?", a: top[0] ? `Örneğin ${top[0].title} (${top[0].volumes} cilt) şu an toplam ${formatPrice(top[0].totalCost)}.` : "Set maliyetleri tabloda yer alıyor." },
        ],
        list: seriesItems(top),
      };
    }
    case "firstVolumes": {
      const items = await firstVolumes(36);
      return {
        body: (
          <LandingSection id="liste" title="Popüler mangaların 1. ciltleri">
            <VolumeGrid items={items} />
          </LandingSection>
        ),
        faq: [
          { q: "Bir seriye 1. ciltten mi başlamalıyım?", a: "Evet, mangalar baştan sona tek hikâye anlatır. Animeyi izlediysen kaldığın yerden devam etmek için anime devamı manga sayfasına bak." },
          { q: "1. ciltler neden daha çabuk tükeniyor?", a: "Yeni okurlar seriye ilk ciltten başladığı için 1. ciltler en çok satılan ciltlerdir; yeni baskıya kadar stokta olmayabilir. Stok alarmı kurarak haberdar olabilirsin." },
        ],
        list: volumeItems(items),
      };
    }
    case "store": {
      const [raw, stores, prof] = await Promise.all([storeBestVolumes(kind.store, 120), storeCheapestShare(), storeProfile(kind.store)]);
      const items = perSeries(raw, 2, 24);
      const me = stores.find((s) => s.slug === kind.store);
      const total = stores.reduce((a, s) => a + s.wins, 0) || 1;
      const diff = prof?.diffPct ?? null;
      const compare = diff == null ? null : Math.abs(diff) < 0.5
        ? "diğer kitapçıların ortalamasıyla hemen hemen aynı"
        : `diğer kitapçıların ortalamasından %${Math.abs(diff).toLocaleString("tr-TR")} daha ${diff < 0 ? "ucuz" : "pahalı"}`;
      const strong = [...(prof?.publishers ?? [])].filter((p) => p.offers >= 10 && p.wins > 0).sort((a, b) => b.wins / b.offers - a.wins / a.offers).slice(0, 3);
      const shipping = !prof || (prof.shippingFee == null && prof.freeFrom == null) ? null
        : [prof.shippingFee != null && (prof.shippingFee === 0 ? "kargo ücretsiz" : `kargo ücreti ${formatPrice(prof.shippingFee)}`), prof.freeFrom != null && `${formatPrice(prof.freeFrom)} ve üzeri siparişte kargo bedava`].filter(Boolean).join(", ");
      const facts = !prof || !me ? [] : ([
        ["Stoktaki manga cildi", me.offers.toLocaleString("tr-TR")],
        ["En ucuz olduğu cilt", me.wins.toLocaleString("tr-TR")],
        ["Ortalama cilt fiyatı", prof.avgPrice != null ? formatPrice(prof.avgPrice) : null],
        ["Liste fiyatına göre ort. indirim", prof.avgDiscount != null ? `%${prof.avgDiscount}` : null],
        ["Yalnızca burada stokta", prof.exclusive ? `${prof.exclusive.toLocaleString("tr-TR")} cilt` : null],
      ] as const).filter(([, v]) => v !== null);
      return {
        body: (
          <>
            {prof && facts.length > 0 && (
              <LandingSection id="ozet" title={`${kind.name} manga almak için uygun mu?`}>
                <p className="max-w-3xl text-[15px] leading-relaxed">
                  {compare && <>{kind.name} ile en az bir başka kitapçıda birden stokta olan {prof.shared.toLocaleString("tr-TR")} cildi karşılaştırdık: {kind.name} fiyatları {compare}. </>}
                  {strong.length > 0 && <>En güçlü olduğu yayınevleri {strong.map((p) => `${p.name} (${p.offers} cildin ${p.wins} tanesinde en ucuz)`).join(", ")}. </>}
                  {shipping && <>Kayıtlarımıza göre {shipping}; tek cilt alırken bu tutarı da hesaba kat.</>}
                </p>
                <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                  {facts.map(([a, b]) => (
                    <div key={a} className="glass-card p-3"><dt className="mag-sm">{a}</dt><dd className="text-lg font-extrabold tabular-nums">{b}</dd></div>
                  ))}
                </dl>
              </LandingSection>
            )}
            <LandingSection id="liste" title={`En ucuz teklifin ${kind.name} olduğu mangalar`} lead={me ? `${kind.name} şu an ${me.offers.toLocaleString("tr-TR")} stoktaki manga cildinin ${me.wins.toLocaleString("tr-TR")} tanesinde en ucuz.` : undefined} tone="mag-pk">
              {items.length ? <VolumeGrid items={items} /> : <p className="text-sm">Şu an bu mağazanın en ucuz olduğu cilt yok.</p>}
            </LandingSection>
            {prof && prof.publishers.length > 0 && (
              <LandingSection id="yayinevleri" title={`${kind.name} hangi yayınevlerinde avantajlı?`} lead="Yayınevine göre stoktaki cilt sayısı, bunların kaçında en ucuz teklifin bu mağazada olduğu ve ortalama cilt fiyatı." more={{ href: "/en-ucuz-manga-nereden-alinir", label: "Tüm kitapçıları karşılaştır" }}>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[480px] border-collapse text-sm">
                    <caption className="sr-only">{kind.name} yayınevlerine göre manga fiyatları</caption>
                    <thead>
                      <tr className="border-b border-[var(--glass-border)] text-left">
                        <th scope="col" className="py-2 pr-3">Yayınevi</th>
                        <th scope="col" className="py-2 pr-3 text-right">Stokta</th>
                        <th scope="col" className="py-2 pr-3 text-right">En ucuz olduğu</th>
                        <th scope="col" className="py-2 text-right">Ort. fiyat</th>
                      </tr>
                    </thead>
                    <tbody>
                      {prof.publishers.map((p) => (
                        <tr key={p.name} className="border-b border-[var(--mag-border)]/40">
                          <td className="py-2 pr-3 font-bold">{p.name}</td>
                          <td className="py-2 pr-3 text-right tabular-nums">{p.offers}</td>
                          <td className="py-2 pr-3 text-right tabular-nums">{p.wins} (%{Math.round((p.wins / p.offers) * 100)})</td>
                          <td className="py-2 text-right tabular-nums">{formatPrice(p.avg)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </LandingSection>
            )}
          </>
        ),
        faq: [
          { q: `${kind.name} manga fiyatları ucuz mu?`, a: me ? `${kind.name}, en ucuz tekliflerin %${Math.round((me.wins / total) * 100)}'ini veriyor (${me.wins.toLocaleString("tr-TR")} cilt). Diğer ciltlerde başka bir mağaza daha ucuz olabilir; cilt sayfasında karşılaştır.` : "Cilt sayfalarında mağaza fiyatlarını karşılaştırabilirsin." },
          { q: `${kind.name}'da kaç manga var?`, a: me ? `Mangastik'in takip ettiği ${me.offers.toLocaleString("tr-TR")} Türkçe manga cildi şu an ${kind.name}'da stokta.` : "Stok bilgisi her gün güncellenir." },
        ],
        list: volumeItems(items),
      };
    }
    case "byGenre": {
      const [all, genres] = await Promise.all([discoverCatalog(), listGenres()]);
      const sorted = [...all].sort(byPop);
      const blocks = genres.slice(0, 14).map((gr) => ({ gr, items: sorted.filter((s) => s.genres.includes(gr.name)).slice(0, 4) })).filter((b) => b.items.length);
      return {
        body: (
          <>
            {blocks.map((b, i) => {
              const page = keywordBySlug(`${b.gr.slug}-manga-onerileri`);
              return (
                <LandingSection key={b.gr.slug} id={`tur-${b.gr.slug}`} title={`${b.gr.name} manga önerileri`} more={{ href: page ? `/${page.slug}` : `/tur/${b.gr.slug}`, label: `Tüm ${b.gr.name.toLocaleLowerCase("tr")} mangalar` }} tone={i % 2 ? "mag-yl" : ""}>
                  <RankedSeriesList items={b.items} />
                </LandingSection>
              );
            })}
          </>
        ),
        faq: [
          { q: "Hangi mangayı okumalıyım?", a: "Sevdiğin film ve dizilerin türünden başla: aksiyon seviyorsan shonen, gerilim seviyorsan psikolojik ve seinen, duygusal hikâyeler seviyorsan dram ve romantik türlerine bak." },
          { q: "Kısa manga önerir misiniz?", a: "5 cilt ve altındaki seriler için kısa manga serileri sayfamıza göz at." },
        ],
        list: seriesItems(blocks.flatMap((b) => b.items)),
      };
    }
    case "beginner":
    case "short":
    case "long":
    case "completed":
    case "single":
    case "kids": {
      const [all, genres] = await Promise.all([discoverCatalog(), listGenres()]);
      const gName = (slug: string) => genres.find((x) => x.slug === slug)?.name ?? "";
      const no = ["korku", "psikolojik", "seinen", "gerilim"].map(gName).filter(Boolean);
      const yes = ["komedi", "gunluk-yasam", "spor", "macera"].map(gName).filter(Boolean);
      const filters: Record<typeof kind.t, (s: CuratedSeries) => boolean> = {
        beginner: (s) => s.completed && s.volumes >= 2 && s.volumes <= 12,
        short: (s) => s.volumes >= 2 && s.volumes <= 5,
        long: (s) => s.volumes >= 20,
        completed: (s) => s.completed && s.volumes >= 2,
        single: (s) => s.volumes === 1,
        kids: (s) => s.genres.some((x) => yes.includes(x)) && !s.genres.some((x) => no.includes(x)),
      };
      const list = all.filter(filters[kind.t]).sort(byPop);
      const top = list.slice(0, 30);
      const faqs: Record<typeof kind.t, { q: string; a: string }[]> = {
        beginner: [
          { q: "Mangaya yeni başlayan ne okumalı?", a: `Popüler, 12 cildi geçmeyen ve bitmiş seriler: ${names(top)}.` },
          { q: "Neden kısa ve bitmiş seriyle başlamalı?", a: "Hem bütçeyi zorlamaz hem de hikâyenin sonunu okuyabilirsin. Beğenirsen uzun serilere geçmek kolay." },
        ],
        short: [
          { q: "En kısa mangalar hangileri?", a: `5 cilt ve altındaki popüler seriler: ${names(top)}.` },
          { q: `Kaç tane kısa manga serisi var?`, a: `Şu an stokta ${list.length} seri 5 cilt veya daha kısa.` },
        ],
        long: [
          { q: "En uzun Türkçe mangalar hangileri?", a: `Türkçe'de 20 cildi aşan popüler seriler: ${names(top)}.` },
          { q: "Uzun bir seriyi ucuza nasıl tamamlarım?", a: "Cilt başı ortalama fiyatı düşük serileri seç ve ciltleri indirim dönemlerinde topla; tabloda her serinin toplam maliyeti yer alıyor." },
        ],
        completed: [
          { q: "Türkçe'de bitmiş mangalar hangileri?", a: `Tamamlanmış popüler seriler: ${names(top)}. Şu an toplam ${list.length} tamamlanmış seri var.` },
          { q: "Tamamlanmış seri ne demek?", a: "Japonya'da hikâyesi bitmiş ve son cildi yayımlanmış seridir. Türkçe baskının tüm ciltleri çıkmamış olabilir; seri sayfasında Türkçe cilt sayısını görebilirsin." },
        ],
        single: [
          { q: "Tek ciltlik manga önerileri neler?", a: `Tek kitapta biten popüler mangalar: ${names(top)}.` },
        ],
        kids: [
          { q: "Çocuğa hangi manga alınır?", a: `Komedi, macera ve spor türündeki seriler genellikle uygundur: ${names(top)}.` },
          { q: "Mangalar çocuklar için uygun mu?", a: "Seriye göre değişir. Korku, psikolojik ve seinen etiketli serilerden kaçın; kaç yaş için uygun olduğu rehberimize göz at." },
        ],
      };
      return {
        body: (
          <>
            <LandingSection id="liste" title={`${k.h1} (${list.length} seri)`}>
              <RankedSeriesList items={top} />
            </LandingSection>
            {(kind.t === "completed" || kind.t === "long") && list.length > 0 && (
              <LandingSection id="maliyet" title="Toplam maliyet tablosu" tone="mag-yl">
                <SeriesCostTable items={[...list].sort((a, b) => a.totalCost - b.totalCost).slice(0, 40)} caption={`${k.h1} toplam maliyet`} />
              </LandingSection>
            )}
          </>
        ),
        faq: faqs[kind.t],
        list: seriesItems(top),
      };
    }
    case "anime": {
      const items = await animeResumeSeries(60);
      return {
        body: (
          <LandingSection id="liste" title="Animeden sonra mangaya devam cilt listesi">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] border-collapse text-sm">
                <caption className="sr-only">Anime devamı için manga ciltleri</caption>
                <thead>
                  <tr className="border-b border-[var(--glass-border)] text-left">
                    <th scope="col" className="py-2 pr-3">Seri</th>
                    <th scope="col" className="py-2 pr-3">Devam cildi</th>
                    <th scope="col" className="py-2 pr-3">Not</th>
                    <th scope="col" className="py-2 text-right">En ucuz</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((s) => (
                    <tr key={s.slug} className="border-b border-[var(--mag-border)]/40 align-top">
                      <td className="py-2 pr-3 font-bold"><Link href={`/seri/${s.slug}`} className="hover:underline">{s.title}</Link></td>
                      <td className="py-2 pr-3">{s.volumeSlug ? <Link href={`/manga/${s.volumeSlug}`} className="underline">{s.resume}. cilt</Link> : `${s.resume}. cilt`}</td>
                      <td className="py-2 pr-3">{s.note ?? ""}</td>
                      <td className="py-2 text-right tabular-nums">{s.price != null ? formatPrice(s.price) : "Stokta yok"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </LandingSection>
        ),
        faq: [
          { q: "Anime bitti, manga hangi ciltten devam ediyor?", a: items.length ? items.slice(0, 4).map((s) => `${s.title}: ${s.resume}. cilt`).join("; ") + ". Tüm liste tabloda." : "Seri sayfalarında animeden devam cildini belirtiyoruz." },
          { q: "Mangayı baştan okumalı mıyım?", a: "Animeler bazı yan hikâyeleri ve iç sesleri atlar; vaktin varsa baştan okumak daha zengin bir deneyim sunar. Ama devam cildinden başlamak da hikâyeyi kaçırmanı sağlamaz." },
        ],
        list: items.map((s) => ({ name: s.title, url: `${SITE_URL}/seri/${s.slug}` })),
      };
    }
    case "genre": {
      const all = await discoverCatalog();
      const list = all.filter((s) => inGenre(s, kind.genre)).sort(byPop);
      const top = list.slice(0, 30);
      const done = list.filter((s) => s.completed);
      return {
        body: (
          <>
            <LandingSection id="liste" title={`En iyi ${kind.name.toLocaleLowerCase("tr")} mangaları (${ay})`} more={{ href: `/tur/${kind.genre}`, label: `Tüm ${list.length} ${kind.name.toLocaleLowerCase("tr")} manga` }}>
              <RankedSeriesList items={top} />
            </LandingSection>
            {done.length > 0 && (
              <LandingSection id="bitmis" title={`Bitmiş ${kind.name.toLocaleLowerCase("tr")} mangaları`} tone="mag-yl">
                <SeriesCostTable items={done.slice(0, 20)} caption={`Bitmiş ${kind.name} mangalar`} />
              </LandingSection>
            )}
          </>
        ),
        faq: [
          { q: `En iyi ${kind.name.toLocaleLowerCase("tr")} manga hangisi?`, a: top.length ? `Okurların en çok ilgi gösterdiği ${kind.name.toLocaleLowerCase("tr")} mangalar: ${names(top)}.` : "Liste her gün güncellenir." },
          { q: `Kaç tane Türkçe ${kind.name.toLocaleLowerCase("tr")} manga var?`, a: `Şu an kitapçılarda ${list.length} ${kind.name.toLocaleLowerCase("tr")} manga serisi satışta; ${done.length} tanesi tamamlanmış.` },
          { q: `Kısa ${kind.name.toLocaleLowerCase("tr")} manga önerir misiniz?`, a: (() => { const sh = list.filter((s) => s.volumes <= 5); return sh.length ? `5 cilt ve altı: ${names(sh, 4)}.` : "Bu türde kısa seri şu an yok; bitmiş seriler tablosuna bakabilirsin."; })() },
        ],
        list: seriesItems(top),
      };
    }
    case "theme": {
      const all = await discoverCatalog();
      const list = all.filter((s) => inTheme(s, kind.terms)).sort(byPop);
      const top = list.slice(0, 30);
      return {
        body: (
          <LandingSection id="liste" title={`${kind.name} mangaları (${list.length} seri)`}>
            {top.length ? <RankedSeriesList items={top} /> : <p className="text-sm">Şu an bu konuda stokta seri yok; liste her gün güncellenir. <Link href="/manga-onerileri" className="underline">Türlere göre manga önerilerine</Link> göz atabilirsin.</p>}
          </LandingSection>
        ),
        faq: [
          { q: `En iyi ${kind.name.toLocaleLowerCase("tr")} mangası hangisi?`, a: top.length ? `Türkçe okuyabileceğin popüler seçenekler: ${names(top)}.` : "Liste her gün güncellenir." },
          { q: "Bu liste nasıl hazırlanıyor?", a: "Serilerin adı, yazarı ve konu özetinde bu konuyu geçen Türkçe mangaları popülerliğe göre sıralıyoruz; fiyatlar her gün kitapçılardan güncellenir." },
        ],
        list: seriesItems(top),
      };
    }
    case "publisher": {
      const [all, pubs] = await Promise.all([discoverCatalog(), listPublishers()]);
      const pub = pubs.find((p) => p.slug === kind.publisher);
      const pname = pub?.name ?? kind.name;
      const list = all.filter((s) => s.publisher === pname).sort(byPop);
      const done = list.filter((s) => s.completed);
      const vcount = list.reduce((a, s) => a + s.inStockCount, 0);
      const avg = vcount ? Math.round(list.reduce((a, s) => a + s.totalCost, 0) / vcount) : null;
      return {
        body: (
          <>
            <LandingSection id="liste" title={`${pname} manga serileri (${list.length})`} more={{ href: `/yayinevi/${kind.publisher}`, label: "Yayınevi sayfası" }}>
              <RankedSeriesList items={list.slice(0, 30)} />
            </LandingSection>
            {list.length > 0 && (
              <LandingSection id="maliyet" title={`${pname} serilerinin set fiyatları`} tone="mag-yl">
                <SeriesCostTable items={list.slice(0, 50)} caption={`${pname} serilerinin set fiyatları`} />
              </LandingSection>
            )}
          </>
        ),
        faq: [
          { q: `${pname} hangi mangaları yayımlıyor?`, a: list.length ? `En popülerleri: ${names(list, 6)}. Toplam ${list.length} serisi satışta.` : "Liste her gün güncellenir." },
          { q: `${pname} mangaları kaç TL?`, a: avg != null ? `Stoktaki ${vcount} cildin en ucuz fiyatlarının ortalaması ${formatPrice(avg)}.` : "Fiyatlar her gün güncellenir." },
          { q: `${pname} tamamlanmış seriler hangileri?`, a: done.length ? names(done, 6) + "." : "Şu an tamamlanmış olarak işaretli seri yok." },
        ],
        list: seriesItems(list.slice(0, 30)),
      };
    }
    case "publishers": {
      const [all, pubs] = await Promise.all([discoverCatalog(), listPublishers()]);
      const rowsP = pubs.map((p) => {
        const xs = all.filter((s) => s.publisher === p.name);
        const v = xs.reduce((a, s) => a + s.inStockCount, 0);
        return { ...p, inStock: v, avg: v ? Math.round(xs.reduce((a, s) => a + s.totalCost, 0) / v) : null, top: xs.sort(byPop).slice(0, 3) };
      });
      return {
        body: (
          <LandingSection id="liste" title={`Türkiye'de manga yayımlayan ${pubs.length} yayınevi`}>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-sm">
                <caption className="sr-only">Türkçe manga yayınevleri</caption>
                <thead>
                  <tr className="border-b border-[var(--glass-border)] text-left">
                    <th scope="col" className="py-2 pr-3">Yayınevi</th>
                    <th scope="col" className="py-2 pr-3 text-right">Seri</th>
                    <th scope="col" className="py-2 pr-3 text-right">Cilt</th>
                    <th scope="col" className="py-2 pr-3 text-right">Ort. cilt</th>
                    <th scope="col" className="py-2">Öne çıkan seriler</th>
                  </tr>
                </thead>
                <tbody>
                  {rowsP.map((p) => {
                    const kw = SEO_KEYWORDS.find((x) => x.kind.t === "publisher" && x.kind.publisher === p.slug);
                    return (
                      <tr key={p.slug} className="border-b border-[var(--mag-border)]/40 align-top">
                        <td className="py-2 pr-3 font-bold"><Link href={kw ? `/${kw.slug}` : `/yayinevi/${p.slug}`} className="hover:underline">{p.name}</Link></td>
                        <td className="py-2 pr-3 text-right tabular-nums">{p.series}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{p.volumes}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{p.avg != null ? formatPrice(p.avg) : "-"}</td>
                        <td className="py-2">{p.top.map((s) => s.title).join(", ")}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </LandingSection>
        ),
        faq: [
          { q: "Türkiye'de hangi yayınevleri manga basıyor?", a: `${pubs.slice(0, 8).map((p) => p.name).join(", ")} ve diğerleri. Toplam ${pubs.length} yayınevinin mangası satışta.` },
          { q: "En çok manga basan yayınevi hangisi?", a: pubs[0] ? `Cilt sayısına göre ${pubs[0].name} (${pubs[0].series} seri, ${pubs[0].volumes} cilt).` : "Tabloda yer alıyor." },
        ],
      };
    }
    case "guide": {
      const gd = GUIDES[kind.topic];
      const [all, genres] = await Promise.all([discoverCatalog(), listGenres()]);
      const no = ["korku", "psikolojik", "seinen", "gerilim"].map((s) => genres.find((x) => x.slug === s)?.name).filter(Boolean) as string[];
      const pool = kind.topic === "yas" ? all.filter((s) => !s.genres.some((x) => no.includes(x))) : all.filter((s) => s.completed && s.volumes <= 12);
      const picks = pool.sort(byPop).slice(0, 8);
      return {
        body: (
          <>
            {gd.sections.map((s, i) => (
              <ProseSection key={s.title} id={`bolum-${i}`} title={s.title} paragraphs={s.paragraphs} tone={i % 2 ? "mag-yl" : ""} />
            ))}
            {picks.length > 0 && (
              <LandingSection id="oneriler" title={kind.topic === "yas" ? "Gençlere uygun popüler mangalar" : "Başlamak için önerilen mangalar"}>
                <RankedSeriesList items={picks} />
              </LandingSection>
            )}
          </>
        ),
        faq: gd.faq,
        list: seriesItems(picks),
      };
    }
    case "series": {
      const infos = (await Promise.all(kind.slugs.map((s) => getSeries(s)))).filter((x) => x != null);
      const volLists = await Promise.all(infos.map((s) => seriesVolumes(s.slug)));
      const editions = infos.map((s, i) => {
        const v = volLists[i];
        const inStock = v.filter((x) => x.price != null);
        const total = inStock.reduce((a, x) => a + (x.price ?? 0), 0);
        const cheapest = inStock.reduce<VolumeCard | null>((a, x) => (a == null || (x.price ?? 0) < (a.price ?? 0) ? x : a), null);
        return { s, v, inStock, total, cheapest };
      });
      const main = editions[0];
      if (!main) return { body: <LandingSection id="yok" title="Seri şu an listede değil"><p className="text-sm">Bu seri şu an kitapçılarda bulunamadı. <Link href="/manga" className="underline">Tüm serilere</Link> göz at.</p></LandingSection>, faq: [] };
      const name = kind.name;
      const last = main.v[main.v.length - 1];
      return {
        body: (
          <>
            <LandingSection id="ozet" title={`${name} Türkçe baskıları ve set maliyeti`}>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] border-collapse text-sm">
                  <caption className="sr-only">{name} baskıları</caption>
                  <thead>
                    <tr className="border-b border-[var(--glass-border)] text-left">
                      <th scope="col" className="py-2 pr-3">Baskı</th>
                      <th scope="col" className="py-2 pr-3">Yayınevi</th>
                      <th scope="col" className="py-2 pr-3 text-right">Türkçe cilt</th>
                      <th scope="col" className="py-2 pr-3 text-right">Stokta</th>
                      <th scope="col" className="py-2 pr-3 text-right">En ucuz cilt</th>
                      <th scope="col" className="py-2 text-right">Stoktakilerin toplamı</th>
                    </tr>
                  </thead>
                  <tbody>
                    {editions.map((e) => (
                      <tr key={e.s.slug} className="border-b border-[var(--mag-border)]/40">
                        <td className="py-2 pr-3 font-bold"><Link href={`/seri/${e.s.slug}`} className="hover:underline">{e.s.title}</Link>{e.s.status === "completed" && <span className="mag-sm ml-1.5">· tamamlandı</span>}</td>
                        <td className="py-2 pr-3">{e.s.publisher}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{e.v.length}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{e.inStock.length}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{e.cheapest?.price != null ? formatPrice(e.cheapest.price) : "-"}</td>
                        <td className="py-2 text-right font-extrabold tabular-nums">{formatPrice(e.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {main.s.description && <p className="mt-4 max-w-3xl text-sm leading-relaxed">{main.s.description}</p>}
              <p className="mt-3 text-sm">
                Her cildin tüm mağazalardaki fiyatı, fiyat geçmişi ve stok alarmı için <Link href={`/seri/${main.s.slug}`} className="font-bold underline">{main.s.title} seri sayfasına</Link> git.
              </p>
            </LandingSection>
            <LandingSection id="ciltler" title={`${name} ciltleri ve en ucuz fiyatları`} tone="mag-pk">
              <VolumeGrid items={main.v.slice(0, 60)} />
            </LandingSection>
          </>
        ),
        faq: [
          { q: `${name} manga kaç cilt?`, a: `Türkiye'de ${main.s.publisher} tarafından ${main.v.length} cildi yayımlandı${last?.number ? ` (son cilt: ${last.number}. cilt)` : ""}${main.s.jpVolumes ? `; Japonya'da ${main.s.jpVolumes} cilt` : ""}${main.s.status === "completed" ? " ve seri tamamlandı" : ""}.` },
          { q: `${name} manga seti kaç TL?`, a: `Şu an stokta olan ${main.inStock.length} cildi her birinin en ucuz fiyatından alırsan toplam ${formatPrice(main.total)} tutuyor.` },
          { q: `${name} mangası en ucuz nereden alınır?`, a: main.cheapest?.price != null ? `En ucuz cilt ${volumeName(main.cheapest.seriesTitle, main.cheapest.number, main.cheapest.label)}: ${formatPrice(main.cheapest.price)}${main.cheapest.store ? ` (${main.cheapest.store})` : ""}. Her cilt için en ucuz mağaza farklı olabilir; cilt kartlarındaki mağaza adına bak.` : "Şu an stokta cilt yok; stok alarmı kurarak haberdar olabilirsin." },
          ...(main.s.animeResumeVolume ? [{ q: `${name} animesinden sonra hangi ciltten devam edilir?`, a: `Animeden sonra mangaya ${main.s.animeResumeVolume}. ciltten devam edebilirsin.${main.s.animeNote ? ` ${main.s.animeNote}` : ""}` }] : []),
        ],
        list: volumeItems(main.v.slice(0, 60)),
        tone: "pk",
      };
    }
    case "existing":
      return { body: null, faq: [] };
  }
}

export default async function KeywordPage({ params }: Props) {
  const k = find((await params).kelime);
  if (!k) notFound();
  const { body, faq, list, tone } = await build(k, k.kind);
  const path = `/${k.slug}`;
  const jsonLd = [
    breadcrumbLd([
      { name: "Ana sayfa", path: "/" },
      { name: "Manga rehberi", path: "/manga-rehberi" },
      { name: k.h1, path },
    ]),
    ...(list?.length
      ? [{ "@context": "https://schema.org", "@type": "ItemList", name: k.h1, numberOfItems: list.length, itemListElement: list.map((x, i) => ({ "@type": "ListItem", position: i + 1, name: x.name, url: x.url })) }]
      : []),
    ...(faq.length ? [faqLd(faq)] : []),
  ];
  const siblings = siblingKeywords(k, 12);

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(jsonLd) }} />
      <PageHero
        tone={tone ?? (k.group === "Rehberler" ? "bu" : k.group === "Kitapçılar" ? "gn" : "yl")}
        crumbs={[{ label: "Ana sayfa", href: "/" }, { label: "Manga rehberi", href: "/manga-rehberi" }, { label: k.h1 }]}
        title={k.h1}
        subtitle={k.description}
      >
        <p className="max-w-3xl text-sm leading-relaxed opacity-90">{k.intro}</p>
      </PageHero>
      {body}
      {faq.length > 0 && <FaqList items={faq} />}
      <KeywordLinks title={`İlgili aramalar: ${k.group.toLocaleLowerCase("tr")}`} items={siblings} />
      <RelatedLandings current={path} />
    </>
  );
}
