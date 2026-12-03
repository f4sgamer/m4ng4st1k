import type { Metadata } from "next";
import Link from "next/link";
import { CommissionCalculator } from "@/components/CommissionCalculator";

export const metadata: Metadata = {
  title: "İkinci El Komisyon Karşılaştırması: Mangastik vs Dolap, Gardrops, Sahibinden, Letgo",
  description:
    "2026 güncel verileriyle Mangastik (%0 satıcı komisyonu, max 49 TL tavanlı & %100 iade garantili alıcı güvencesi) ile Dolap, Gardrops, Sahibinden ve Letgo kesintilerini karşılaştır.",
  alternates: { canonical: "/ikinci-el/komisyonlar" },
};

const SOLUTIONS = [
  {
    problem: "Dolap ve Sahibinden satıcıdan %15 kesiyor, kitap satınca elde para kalmıyor",
    solution: "Mangastik'te satıcı komisyonu %0. 150 TL'ye koyduğun mangadan cebine kuruşu kuruşuna 150 TL girer.",
  },
  {
    problem: "Gardrops '%0 komisyon' reklamı yapıp 100 TL'lik kitaba 81–87 TL alıcı koruma ekliyor",
    solution: "Mangastik alıcı güvencesi yalnızca %4,9 (min 9,90 TL, en fazla 49 TL tavan!). 150 TL'lik mangada alıcı koruması sadece 9,90 TL.",
  },
  {
    problem: "Satıcı yanlış veya hasarlı ürün gönderince bile alıcı koruma ücreti iade edilmiyor (Şikayetvar'daki en büyük şikayet)",
    solution: "Mangastik %100 İade Garantisi: Satıcı ürünü kargolamazsa veya ilan dışı/hasarlı gönderirse alıcı güvence ücreti de tamamen iade edilir.",
  },
  {
    problem: "Habersiz 'Bestseller / Profesyonel Satıcı' yapılıp sürpriz komisyon kesilmesi & kargo desi sürprizleri",
    solution: "Gizli statü değişikliği yok. Manga boyutları katalogdan bilindiği için kargo sabit şeffaf paket tarifesindedir (1–2 cilt 39,90 TL, 3–8 cilt 59,90 TL).",
  },
  {
    problem: "'Ayşe için özel ilan / bu ilanı satın almayın' çöplüğü ve kargo masrafı",
    solution: "Sistem içi teklif (pazarlık) ile kabul edilen fiyat doğrudan alıcıya tanımlanır; aynı şehirde elden teslimde ise hem alıcıya hem satıcıya %0 ücret!",
  },
];

export default function CommissionsPage() {
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-3xl">
          <p className="text-xs text-muted">
            <Link href="/ikinci-el" className="hover:text-accent2">‹ İkinci El Pazarına dön</Link>
          </p>
          <h1 className="page-title mt-1">Neden Mangastik? Şeffaf Komisyon Karşılaştırması</h1>
          <p className="mt-1.5 text-sm text-muted">
            Türkiye&apos;deki ikinci el sitelerinde manga alıcı ve satıcılarının Şikayetvar ve sosyal medyada en çok yakındığı tüm gizli kesintileri
            kaldırdık. Aşağıdaki kaydırıcıyla 2026 güncel tarifelerini anında kıyasla.
          </p>
        </div>
        <Link href="/ikinci-el/sat" className="btn-primary px-5 py-2.5 text-sm">
          %0 Komisyonla Satmaya Başla →
        </Link>
      </div>

      <CommissionCalculator />

      <section className="space-y-4">
        <h2 className="page-title">Diğer platformlardaki 5 büyük soruna Mangastik çözümü</h2>
        <div className="grid gap-4 md:grid-cols-2">
          {SOLUTIONS.map((s) => (
            <article key={s.problem} className="glass p-5">
              <p className="text-xs font-bold tracking-wide text-price uppercase">Diğer sitelerde şikayet</p>
              <p className="mt-1 text-sm font-semibold">{s.problem}</p>
              <p className="mt-3 text-xs font-bold tracking-wide text-drop uppercase">Mangastik çözümü</p>
              <p className="mt-1 text-sm leading-relaxed text-muted">{s.solution}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
