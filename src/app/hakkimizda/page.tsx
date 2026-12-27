import type { Metadata } from "next";
import Link from "next/link";
import { TextPage } from "@/components/TextPage";
import { cachedSiteStats } from "@/db/cached";
import { pageMeta } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMeta({
  title: "Hakkımızda — Mangastik Nedir, Fiyatlar Nasıl Toplanır?",
  description: "Mangastik nedir, Türkçe manga fiyatlarını nasıl karşılaştırır, sıralamalar neye göre yapılır, site nasıl gelir elde eder? Yöntemimizi ve ilkelerimizi açıkça anlatıyoruz.",
  ogTitle: "Mangastik Nedir?",
  path: "/hakkimizda",
});
const A = ({ href, children }: { href: string; children: React.ReactNode }) => <Link href={href} className="font-bold underline underline-offset-4">{children}</Link>;

export default async function Page() {
  const st = await cachedSiteStats();
  return (
    <TextPage
      title="Hakkımızda"
      subtitle="Mangastik, Türkçe mangaların kitapçılardaki fiyatlarını karşılaştıran bağımsız bir sitedir."
      sections={[
        { title: "Ne yapıyoruz?", body: (
          <>
            <p>Aynı manga cildi aynı gün farklı kitapçılarda çok farklı fiyatlara satılabiliyor. Mangastik bu fiyatları tek sayfada yan yana getirir. Şu an {st.stores} mağazadan {st.series.toLocaleString("tr-TR")} Türkçe manga serisini takip ediyoruz.</p>
            <p>Fiyatların yanında <A href="/takvim">çıkış takvimi</A>, serilerin eksik ciltlerini en ucuza tamamlama hesabı, fiyat geçmişi, stok ve fiyat alarmları ile <A href="/anime-devami-manga">animeden sonra hangi ciltten devam edileceğini</A> gösteren bir rehber de var.</p>
          </>
        ) },
        { title: "Fiyatlar nereden geliyor?", body: (
          <>
            <p>Fiyat ve stok bilgisi mağazaların herkese açık ürün sayfalarından otomatik toplanır ve düzenli olarak yenilenir. Ürünler önce ISBN ile, ISBN yoksa ad ve cilt numarasıyla doğru cilde eşleştirilir.</p>
            <p>Otomatik eşleştirme hata yapabilir ve bir fiyat biz yenilemeden değişebilir. Geçerli olan her zaman mağazanın kendi sayfasındaki fiyattır. Yanlış bir şey görürsen <A href="/iletisim">bize bildir</A>.</p>
          </>
        ) },
        { title: "Sıralamalar neye göre?", body: (
          <p>Cilt sayfalarında teklifler fiyata göre sıralanır. Popüler seri listeleri okur ilgisine göre oluşur. Mağazalardan aldığımız komisyon bu sıralamaları değiştirmez; ücretli tanıtım varsa ayrıca belirtilir.</p>
        ) },
        { title: "Site nasıl gelir elde ediyor?", body: (
          <p>Bazı mağaza bağlantıları iş ortaklığı bağlantısıdır: oradan alışveriş yaparsan komisyon kazanabiliriz, ödediğin fiyat değişmez. Sitede reklam da gösterilebilir. Ayrıntılar <A href="/gizlilik#satis-ortakligi">satış ortaklığı açıklamasında</A>.</p>
        ) },
        { title: "Otomatik ve yapay zekâ destekli bölümler", body: (
          <p>Haberler bölümü, kaynağı belirtilen yayınlardan otomatik derlenen kısa alıntılardan oluşur; tam metin için kaynağa bağlantı verilir. <A href="/oneri-asistani">Öneri asistanının</A> yanıtlarını yapay zekâ üretir. İkisi de hata içerebilir.</p>
        ) },
        { title: "Neyi yapmıyoruz?", body: (
          <p>Manga taraması, korsan okuma veya indirme bağlantısı paylaşmıyoruz. Yalnızca Türkiye&apos;de yasal olarak satılan baskıları listeliyoruz. Hiçbir yayınevi veya mağazaya bağlı değiliz.</p>
        ) },
        { title: "Bize ulaş", body: <p>Öneri, hata bildirimi, içerik kaldırma talebi ve iş birliği için <A href="/iletisim">iletişim formunu</A> kullanabilirsin. Kurallar için <A href="/kullanim-kosullari">kullanım koşullarına</A>, veriler için <A href="/gizlilik">gizlilik metnine</A> bak.</p> },
      ]}
    />
  );
}
