import type { Metadata } from "next";
import Link from "next/link";
import { CommissionCalculator } from "@/components/CommissionCalculator";
import { PageBand, PageHero } from "@/components/PageBand";

export const metadata: Metadata = {
  title: "İkinci El Ücretler ve Alıcı Güvencesi — Mangastik",
  description:
    "Mangastik İkinci El Manga Pazarı şeffaf ücret tarifesi: Yalnızca %5 satıcı komisyonu (tavan 125 TL), %4,9 + 4,90 TL alıcı güvencesi (tavan 79 TL, iadede %100 geri ödemeli) ve elden teslimde %0 ücret.",
  alternates: { canonical: "/ikinci-el/komisyonlar" },
};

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
            30 Saniyede İlan Ver →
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
      </PageBand>
    </>
  );
}
