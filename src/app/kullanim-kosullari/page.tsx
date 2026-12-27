import type { Metadata } from "next";
import Link from "next/link";
import { TextPage } from "@/components/TextPage";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Kullanım Koşulları",
  description: "Mangastik kullanım koşulları: fiyat bilgilerinin niteliği, hesap kuralları, topluluk ve sohbet kuralları, yasak kullanımlar, telif bildirimi ve sorumluluk sınırları.",
  path: "/kullanim-kosullari",
});
const A = ({ href, children }: { href: string; children: React.ReactNode }) => <Link href={href} className="font-bold underline underline-offset-4">{children}</Link>;

export default function Page() {
  return (
    <TextPage
      title="Kullanım koşulları"
      subtitle="Siteyi kullanırken geçerli olan kurallar. Siteyi kullanman bu koşulları kabul ettiğin anlamına gelir."
      sections={[
        { title: "Hizmetin niteliği", body: <p>Mangastik bir fiyat karşılaştırma ve manga topluluğu sitesidir. Yeni ürün satmaz; mağaza bağlantısıyla yaptığın alışverişin sözleşmesi seninle mağaza arasındadır. Fiyat, stok ve çıkış tarihleri bilgi amaçlıdır, satın almadan önce mağaza sayfasından doğrula.</p> },
        { title: "Hesabın", body: <p>Hesap açarken sana ait bir e-posta adresi kullan ve parolanı kimseyle paylaşma. Hesabınla yapılan işlemlerden sen sorumlusun. Hesabını ve ona bağlı verileri <A href="/hesap">hesap sayfasından</A> istediğin zaman silebilirsin.</p> },
        { title: "Topluluk ve sohbet kuralları", body: (
          <>
            <p>Yorum, değerlendirme ve mesajlarında şunlar yasaktır:</p>
            <ul className="list-disc space-y-1 pl-5">
              <li>Hakaret, tehdit, nefret söylemi, taciz ve başkasının kişisel bilgisini paylaşmak</li>
              <li>Cinsel içerik ve hukuka aykırı her türlü paylaşım</li>
              <li>Korsan manga okuma veya indirme bağlantıları</li>
              <li>İstenmeyen reklam, dolandırıcılık ve yanıltıcı bağlantılar</li>
              <li>Uyarısız spoiler</li>
            </ul>
            <p>Kurallara aykırı içeriği kaldırabilir, hesabı kısıtlayabilir veya kapatabiliriz. Rahatsız edici bir içerik görürsen Şikâyet et seçeneğini kullan.</p>
          </>
        ) },
        { title: "Paylaştığın içerik", body: <p>Yazdıklarının hakkı sende kalır. Sitede yayımlayabilmemiz için içeriğini gösterme, saklama ve teknik olarak biçimlendirme izni vermiş olursun; içeriği sildiğinde bu izin sona erer. Paylaştığın içeriğin hukuki sorumluluğu sana aittir.</p> },
        { title: "Yasak kullanımlar", body: <p>Sitenin güvenliğini veya çalışmasını bozmak, başkasının hesabına erişmeye çalışmak, izinsiz yoğun otomatik istek göndermek ve site verisini izinsiz toplu olarak kopyalayıp yayımlamak yasaktır.</p> },
        { title: "Telif ve markalar", body: <p>Kapak görselleri, seri adları ve logolar hak sahiplerine aittir; ürünü tanıtmak için gösterilir. Hakkı sana ait bir içeriğin kaldırılmasını istersen <A href="/iletisim">iletişim formundan</A> &ldquo;Telif ve içerik kaldırma&rdquo; konusunu seçerek yaz.</p> },
        { title: "Sorumluluk", body: <p>Site &ldquo;olduğu gibi&rdquo; sunulur; kesintisiz veya hatasız çalışacağı garanti edilmez. Sorumluluk sınırlarının tamamı <A href="/gizlilik#sorumluluk-reddi">sorumluluk reddi</A> bölümündedir. Bu koşullar tüketici mevzuatından doğan haklarını sınırlamaz.</p> },
        { title: "Değişiklikler ve uygulanacak hukuk", body: <p>Koşulları güncelleyebiliriz; güncel metin her zaman bu sayfadadır. Uyuşmazlıklarda Türk hukuku uygulanır.</p> },
      ]}
    />
  );
}
