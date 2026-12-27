import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import { CommissionCalculator } from "@/components/CommissionCalculator";
import { PageBand, PageHero } from "@/components/PageBand";
import { PRO_PERKS, PRO_PLANS, PROMOTION_PACKAGES, HOME_SHOWCASE_SLOTS, MARKET_LIMITS, topupBonus, TOPUP_OPTIONS_KURUS } from "@/lib/market-shared";
import { formatPrice } from "@/lib/text";

export const metadata: Metadata = pageMeta({
  title: "İkinci El Ücretler ve Alıcı Güvencesi",
  description:
    "Mangastik İkinci El Manga Pazarı şeffaf ücret tarifesi: Yalnızca %5 satıcı komisyonu (tavan 125 TL), %4,9 + 4,90 TL alıcı güvencesi (tavan 79 TL, iadede %100 geri ödemeli) ve elden teslimde %0 ücret.",
  path: "/ikinci-el/komisyonlar",
});

const PRINCIPLES = [
  {
    title: "Yalnızca %5 Satıcı Komisyonu (Tavan 125 TL)",
    body: "Standart ikinci el satışlarda satıcıdan yüksek oranlı kesintiler yerine dengeli %5 hizmet bedeli alınır (en az 7,50 TL, en fazla 125 TL tavan). Yüksek fiyatlı koleksiyon setlerinde tavan kuralı satıcıyı korur.",
  },
  {
    title: "Şeffaf ve Tavanlı Alıcı Güvencesi (%4,9 + 4,90 TL)",
    body: "Küçük tutarlı tek cilt mangalarda ürüne yakın sabit ek ücretler çıkarmayız. Alıcı güvencesi %4,9 + 4,90 TL olarak net hesaplanır ve 79 TL tavanı aşmaz.",
  },
  {
    title: "İadede %100 Güvence Bedeli İadesi",
    body: "Satıcı ürünü göndermediğinde veya ilandan farklı/hasarlı ürün gönderdiğinde yalnızca ürün tutarı değil, alıcının ödediği güvence bedeli de kuruşu kuruşuna iade edilir.",
  },
  {
    title: "Sabit Manga Paket Kargosu — Desi Sürprizi Yok",
    body: "Manga ciltlerinin boyut ve ağırlığı kataloğumuzdan bilindiği için kargo sabit şeffaf basamaklardadır: 1–2 cilt 39,90 TL, 3–8 cilt 59,90 TL, 9+ cilt 89,90 TL.",
  },
  {
    title: "Gizli Statü Değişikliği Yok",
    body: "Satış sayın arttı diye bilgilerin dışında otomatik farklı bir tarifeye geçirilmezsin. Tüm bireysel satıcılar için aynı şeffaf tarife geçerlidir.",
  },
  {
    title: "Sistem İçi Pazarlık & Elden Teslimde %0 Ücret",
    body: "Kişiye özel ilan açmaya gerek kalmadan doğrudan ilan içinden teklif verilebilir; aynı şehirde elden teslim seçeneğinde hem alıcıya hem satıcıya 0 TL ücret uygulanır.",
  },
];

export default function CommissionsPage() {
  return (
    <>
      <PageHero
        tone="yl"
        crumbs={[
          { label: "Ana sayfa", href: "/" },
          { label: "İkinci El Pazarı", href: "/ikinci-el" },
          { label: "Ücretler & Güvence" },
        ]}
        title="Şeffaf Ücretler ve Alıcı Güvencesi"
        subtitle="İkinci el manga alım-satımında ne satıcıyı ne alıcıyı yoran, tüm kesintileri önceden kuruşu kuruşuna gösteren adil tarife."
        actions={
          <Link href="/ikinci-el/sat" className="btn-primary text-sm">
            30 Saniyede İlan Ver
          </Link>
        }
      />

      <PageBand tone="wh" innerClassName="space-y-10">
        <CommissionCalculator />

        <section className="space-y-4">
          <h2 className="mag-section-h2">Mangastik Pazaryeri İlkeleri</h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {PRINCIPLES.map((p) => (
              <article key={p.title} className="mag-panel p-5">
                <h3 className="font-display text-lg">{p.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{p.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="one-cikarma" className="space-y-4">
          <h2 className="mag-section-h2">İlanını öne çıkar (isteğe bağlı)</h2>
          <p className="max-w-3xl text-sm text-muted">
            İlan vermek her zaman ücretsiz. Daha hızlı satmak istersen ilanını öne çıkarabilirsin. Mangastik ana sayfasında ikinci el ilanlar
            <b> yalnızca Ana Sayfa Vitrini</b> paketiyle görünür ve aynı anda en fazla {HOME_SHOWCASE_SLOTS} ilan yer alır. Öne çıkan ilanlar “Reklam” olarak işaretlenir;
            satıcı puanı, rozet veya değerlendirmeler ücretle alınamaz.
          </p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {PROMOTION_PACKAGES.map((p) => (
              <article key={p.key} className="mag-panel flex flex-col p-4">
                <h3 className="font-display text-base">{p.label}</h3>
                {p.badge && <span className="mag-badge mag-badge-yl mt-1 w-fit text-[10px]">{p.badge}</span>}
                <p className="mt-2 flex-1 text-xs leading-relaxed text-muted">{p.desc}</p>
                <p className="mt-3 font-display text-xl">
                  {formatPrice(p.priceKurus)}
                  {p.listKurus && <s className="ml-2 text-xs font-medium text-muted">{formatPrice(p.listKurus)}</s>}
                  <span className="ml-1 text-xs font-medium text-muted">{p.days ? `/ ${p.days} gün` : "/ tek sefer"}</span>
                </p>
              </article>
            ))}
          </div>
          <p className="text-xs text-muted">
            Ödeme Mangastik bakiyesiyle yapılır. Bakiye yüklemede bonus: {TOPUP_OPTIONS_KURUS.filter((k) => topupBonus(k) > 0).map((k) => `${formatPrice(k)} yüklemeye +${formatPrice(topupBonus(k))}`).join(", ")}.
            İlan kurallara aykırı bulunup kaldırılırsa kullanılmayan gün bedeli bakiyene iade edilir.
          </p>
        </section>

        <section id="pro" className="space-y-4">
          <h2 className="mag-section-h2">Pro Dükkan</h2>
          <div className="grid gap-4 md:grid-cols-[1fr_auto]">
            <ul className="mag-panel list-disc space-y-1.5 p-5 pl-9 text-sm">
              {PRO_PERKS.map((x) => <li key={x}>{x}</li>)}
            </ul>
            <div className="mag-panel space-y-2 p-5 text-sm">
              {Object.values(PRO_PLANS).map((pl) => (
                <p key={pl.label}><b>{pl.label}</b>: {formatPrice(pl.priceKurus)}</p>
              ))}
              <p className="text-xs text-muted">Ücretsiz hesapta {MARKET_LIMITS.freeActiveListings} aktif ilan. Komisyon oranları Pro olsun olmasın herkes için aynı.</p>
              <Link href="/ikinci-el/cuzdan#pro" className="btn-primary inline-block text-xs">Pro&apos;ya geç</Link>
            </div>
          </div>
        </section>
      </PageBand>
    </>
  );
}
