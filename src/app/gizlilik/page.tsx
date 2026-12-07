import type { Metadata } from "next";
import { PageBand, PageHero } from "@/components/PageBand";

export const metadata: Metadata = { title: "Gizlilik ve aydınlatma metni", alternates: { canonical: "/gizlilik" } };

const H = ({ children }: { children: React.ReactNode }) => (
  <h2 className="mt-8 border-t-2 border-[var(--mag-border)] pt-6 pb-2 font-display text-xl">{children}</h2>
);

export default function Privacy() {
  return (
    <>
      <PageHero
        tone="bot"
        crumbs={[{ label: "Ana sayfa", href: "/" }, { label: "Gizlilik" }]}
        eyebrow={<span className="mag-badge mag-badge-preorder">KVKK &amp; ÇEREZLER</span>}
        title="Gizlilik ve aydınlatma metni"
        subtitle="Bu metin, Mangastik'in (mangastik.com) hangi kişisel verileri neden işlediğini şeffafça anlatır."
      />

      <PageBand tone="wh">
        <article className="mx-auto max-w-3xl text-[15.5px] leading-[1.75]">
          <H>Hangi veriler işlenir</H>
          <p>
            Hesap açarsan e-posta adresin, parolanın geri döndürülemez özeti, favorilerin, koleksiyonun ve fiyat alarmların saklanır. Hesap açmadan siteyi kullanırken kimliğini belirten bir veri istenmez. Mağazaya giderken hangi ürüne tıklandığı sayılır; bu sayım IP adresi veya hesap bilgisi içermez. Sunucu, güvenlik için kısa süreli erişim kaydı tutar.
          </p>

          <H>Neden işlenir</H>
          <p>
            Hesabını çalıştırmak, seçtiğin ciltleri göstermek ve istediğin fiyat alarmlarını iletmek için; hukuki dayanak, üyelik ilişkisinin kurulması ve yürütülmesidir. Reklam e-postası gönderilmez, veriler satılmaz.
          </p>

          <H>Topluluk içerikleri</H>
          <p>
            Cilt değerlendirmeleri, yorumlar ve tartışma başlıkları seçtiğin kullanıcı adıyla herkese açık yayımlanır. Değerlendirdiğin cilt kitaplığındaysa yanında &ldquo;Kitaplığında var&rdquo; rozeti görünür.
            Bir cilt hakkında soru sorulduğunda, o cildi kitaplığında tutan bazı kullanıcılara bildirim gider; soran kişiye kimin bildirim aldığı gösterilmez. Rafın gizliyse kullanıcı adın rafına bağlanmaz ve takip akışlarında görünmezsin.
            Şikâyet ve moderasyon kayıtları, hukuki yükümlülükler için saklanır.
          </p>

          <H>Kimlerle paylaşılır</H>
          <p>
            Site trafiği Cloudflare üzerinden geçer. E-posta gönderimi açıldığında adresin, iletiyi taşıyan e-posta hizmetiyle paylaşılır.
          </p>

          <H>Çerezler ve reklamlar</H>
          <p>
            Giriş yaptığında oturumunu açık tutan zorunlu bir çerez kullanılır; tema seçimin tarayıcında saklanır. Sitede Google AdSense reklamları etkin olduğunda Google ve iş ortakları, ilgi alanına göre veya genel reklamlar gösterebilmek için çerez kullanabilir; dilediğinde Google Reklam Ayarları üzerinden kişiselleştirilmiş reklamları kapatabilirsin.
          </p>

          <H>Mağaza ve pazaryeri bağlantıları (Satış Ortaklığı)</H>
          <p>
            Mangastik, Amazon Gelir Ortaklığı Programı ve diğer mağaza/pazaryeri satış ortaklığı programlarına katılabilir; bu bağlantılar üzerinden yapılan nitelikli satın alımlardan komisyon kazanabilir. Bu durum ödediğin fiyatı değiştirmez. Mağazaya veya pazaryerine geçtiğinde ilgili sitenin kendi gizlilik ve çerez kuralları geçerlidir.
          </p>

          <H>Hakların</H>
          <p>
            Hesap sayfasından hesabını ve ona bağlı bütün verileri istediğin an silebilirsin. KVKK&apos;nın 11. maddesindeki diğer hakların için site yöneticisine başvurabilirsin.
          </p>
        </article>
      </PageBand>
    </>
  );
}
