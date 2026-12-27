import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import { PageBand, PageHero } from "@/components/PageBand";

export const metadata: Metadata = pageMeta({
  title: "Topluluk Kuralları",
  description: "Mangastik topluluğunda değerlendirme, yorum ve tartışma kuralları: spoiler, korsan bağlantı yasağı, saygı ve şikâyet süreci.",
  path: "/topluluk/kurallar",
});

const H = ({ children }: { children: React.ReactNode }) => (
  <h2 className="mt-8 border-t border-[var(--glass-border)] pt-6 pb-2 font-display text-xl">{children}</h2>
);

export default function RulesPage() {
  return (
    <>
      <PageHero
        tone="bot"
        crumbs={[{ label: "Ana sayfa", href: "/" }, { label: "Topluluk", href: "/topluluk" }, { label: "Kurallar" }]}
        title="Topluluk kuralları"
        subtitle="Kısa ve net: saygılı ol, spoiler'ı işaretle, korsan bağlantı paylaşma."
      />
      <PageBand tone="wh">
        <article className="mx-auto max-w-3xl text-[15.5px] leading-[1.75]">
          <H>1. Saygı</H>
          <p>Fikirlere itiraz edebilirsin, kişilere saldıramazsın. Hakaret, küfür, taciz, nefret söylemi ve kışkırtma içeren mesajlar yayından kaldırılır; tekrarlayan hesaplar kapatılır.</p>

          <H>2. Spoiler&apos;ı işaretle</H>
          <p>
            Hikâyeden bahsediyorsan spoiler seçeneğini kullan ve mümkünse <b>kaçıncı cilde kadar</b> spoiler içerdiğini seç. Mangastik, okurların okundu işaretlediği ciltlere bakarak
            daha ilerisini anlatan yorumları otomatik bulanıklaştırır (spoiler kalkanı). Sohbette spoiler gibi duran mesajların üstü kendiliğinden kapanır ve dokununca açılır; bu bir tahmindir, her spoiler&apos;ı yakalamaz. İşaretlenmemiş spoiler şikâyet edilebilir.
          </p>

          <H>3. Korsan bağlantı yok</H>
          <p>
            İzinsiz okuma/indirme sitelerine bağlantı, &ldquo;şurada okunuyor&rdquo; yönlendirmesi ya da dosya paylaşımı yasaktır; bu tür bağlantılar otomatik engellenir.
            Türkçe manga yayıncılığı, eserleri yasal yollarla alan okurlar sayesinde ayakta kalıyor.
          </p>

          <H>Görsel, GIF ve etiketler</H>
          <p>
            Sohbete kendi çektiğin fotoğrafları (rafın, yeni aldığın cilt) ekleyebilirsin. Manga sayfası taraması, çıplaklık, şiddet ya da başkasının izinsiz fotoğrafı paylaşılamaz.
            Görseldeki spoiler için de spoiler seçeneğini kullan. Kimseyi rahatsız etmek için üst üste etiketleme.
          </p>

          <H>4. Reklam ve spam</H>
          <p>Kendi ürününün, kanalının ya da ilanının tanıtımını yapma (ikinci el satışlar için <Link href="/ikinci-el" className="underline">İkinci El</Link> bölümü var). Bir mesajda en fazla 2 bağlantı paylaşılabilir; yeni hesaplar ilk gün sınırlı sayıda mesaj yazabilir.</p>

          <H>5. Kişisel bilgiler</H>
          <p>Kendinin ya da başkasının telefon, adres, e-posta gibi kişisel bilgilerini paylaşma. Yazdıkların kullanıcı adınla herkese açık görünür; kitaplığın gizliyse rafın bağlantılanmaz.</p>

          <H>6. Değerlendirmeler dürüst olsun</H>
          <p>
            Baskı değerlendirmeleri Türkçe baskı hakkındadır (çeviri, kâğıt, kapak, fiyat). Cildi rafına ekleyenlerin değerlendirmesinde <b>Kitaplığında var</b> rozeti görünür.
            Yayınevi, mağaza ya da rakip adına yönlendirilmiş, ücret karşılığı veya sahte değerlendirme yasaktır.
          </p>

          <H>Yazdıklarından sen sorumlusun</H>
          <p>
            Sohbette, yorumlarda ve değerlendirmelerde paylaştığın her şeyin sorumluluğu sana aittir; bunlar Mangastik&apos;in görüşü değildir.
            Ayrıntılar <Link href="/gizlilik#sohbet-sorumluluk" className="underline">sohbet sorumluluk reddinde</Link>.
          </p>

          <H>Şikâyet ve kaldırma süreci</H>
          <p>
            Her mesajın menüsünde <b>Şikâyet et</b> seçeneği vardır (telefonda mesaja basılı tut). Şikâyetler yönetim paneline düşer ve en kısa sürede incelenir. Kurallara ya da hukuka aykırı bulunan içerik yayından kaldırılır,
            yazarına bilgi verilir. Mangastik, kullanıcı içerikleri bakımından 5651 sayılı Kanun kapsamında yer sağlayıcıdır; kişilik hakkı ihlali ve diğer hukuka aykırılık bildirimleri de aynı yoldan iletilebilir.
          </p>
          <p className="mt-4">
            <Link href="/topluluk" className="book-a">Topluluğa dön</Link>
          </p>
        </article>
      </PageBand>
    </>
  );
}
