import type { Metadata } from "next";
import Link from "next/link";
import { PageBand, PageHero } from "@/components/PageBand";

export const metadata: Metadata = { title: "Gizlilik ve aydınlatma metni", alternates: { canonical: "/gizlilik" } };

const H = ({ children }: { children: React.ReactNode }) => (
  <h2 className="mt-8 border-t border-[var(--glass-border)] pt-6 pb-2 font-display text-xl">{children}</h2>
);

export default function Privacy() {
  return (
    <>
      <PageHero
        tone="bot"
        crumbs={[{ label: "Ana sayfa", href: "/" }, { label: "Gizlilik" }]}
        title="Gizlilik ve aydınlatma metni"
        subtitle="Bu metin, Mangastik'in (mangastik.com) hangi kişisel verileri neden işlediğini şeffafça anlatır."
      />

      <PageBand tone="wh">
        <article className="mx-auto max-w-3xl text-[15.5px] leading-[1.75]">
          <H>Hangi veriler işlenir</H>
          <p>
            Hesap açarsan e-posta adresin, parolanın geri döndürülemez özeti, favorilerin, koleksiyonun ve fiyat alarmların saklanır. Hesap açmadan siteyi kullanırken kimliğini belirten bir veri istenmez. Mağazaya giderken hangi ürüne tıklandığı sayılır; bu sayım IP adresi veya hesap bilgisi içermez. Sunucu, güvenlik için kısa süreli erişim kaydı tutar.
          </p>

          <p className="mt-3">
            İletişim formunu kullanırsan adın, e-posta adresin ve mesajın yalnızca başvurunu yanıtlamak için kaydedilir ve en fazla bir yıl saklanır.
          </p>

          <H>Neden işlenir</H>
          <p>
            Hesabını çalıştırmak, seçtiğin ciltleri göstermek ve istediğin fiyat alarmlarını iletmek için; hukuki dayanak, üyelik ilişkisinin kurulması ve yürütülmesidir. Veriler satılmaz.
          </p>

          <H>Topluluk içerikleri</H>
          <p>
            Cilt değerlendirmeleri, yorumlar ve tartışma başlıkları seçtiğin kullanıcı adıyla herkese açık yayımlanır. Değerlendirdiğin cilt kitaplığındaysa yanında &ldquo;Kitaplığında var&rdquo; rozeti görünür.
            Bir cilt hakkında soru sorulduğunda, o cildi kitaplığında tutan bazı kullanıcılara bildirim gider; soran kişiye kimin bildirim aldığı gösterilmez. Rafın gizliyse kullanıcı adın rafına bağlanmaz ve takip akışlarında görünmezsin.
            Sohbete eklediğin görseller herkese açıktır; yüklenirken yeniden kodlanır, konum ve cihaz bilgileri silinir. Mesajını sildiğinde metni ve görseli de silinir.
            Bir sohbeti açık tuttuğunda kullanıcı adın o sohbetin &ldquo;burada&rdquo; listesinde görünür; bu bilgi kaydedilmez. GIF&apos;ler nekos.best kaynağından Mangastik sunucusu üzerinden gelir, senin bilgilerin oraya gitmez.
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
          <p id="satis-ortakligi">
            Mangastik, Amazon Gelir Ortaklığı Programı ve diğer mağaza/pazaryeri iş ortağı programları kapsamında nitelikli satın alımlardan komisyon kazanabilir; bu durum ödediğin fiyatı değiştirmez. Bir Amazon Ortağı olarak Mangastik, uygun satın alımlardan gelir elde eder. Komisyon, mağazaların sıralanmasını veya sitedeki değerlendirmeleri etkilemez. Mağazaya veya pazaryerine geçtiğinde ilgili sitenin kendi gizlilik ve çerez kuralları geçerlidir.
          </p>

          <H>Sorumluluk reddi</H>
          <div id="sorumluluk-reddi" className="space-y-4">
            <p>
              <strong>Fiyat, stok ve çıkış tarihleri.</strong> Fiyatlar, stok durumları, kargo bilgileri ve indirimler mağazalardan otomatik olarak toplanır ve belirli aralıklarla güncellenir; gösterildikleri an değişmiş olabilirler. Geçerli fiyat ve koşullar, satın alımı yaptığın mağazanın sayfasında gördüklerindir. Takvimdeki çıkış tarihleri yayınevi ve mağaza duyurularına dayanır, ertelenebilir veya iptal edilebilir. Fiyat alarmlarının zamanında veya hiç ulaşmaması mümkündür.
            </p>
            <p>
              <strong>Satın alımlar Mangastik üzerinden yapılmaz.</strong> Mangastik bir mağaza değildir; yeni ürün satmaz, sipariş almaz, ödeme tahsil etmez. Mağaza bağlantılarıyla yaptığın alışverişlerde sipariş, teslimat, iade, garanti ve müşteri hizmetleri tamamen ilgili mağazanın sorumluluğundadır. Mağazalar ve pazaryerleriyle aramızdaki iş ortaklığı, onların ürün veya hizmetlerine kefil olduğumuz anlamına gelmez.
            </p>
            <p>
              <strong>Bilgilerin doğruluğu.</strong> Seri, cilt, ISBN, çevirmen, yayınevi ve tür bilgileri özenle derlense de hata, eksik veya güncel olmayan bilgi içerebilir. Site içeriği &ldquo;olduğu gibi&rdquo; sunulur; doğruluğu, eksiksizliği veya belirli bir amaca uygunluğu konusunda açık ya da örtülü bir garanti verilmez. Bir hata görürsen bize bildirmen yeterli.
            </p>
            <p>
              <strong>Öneri asistanı ve otomatik eşleştirme.</strong> Öneri asistanının yanıtları yapay zekâ ile üretilir ve hatalı, eksik veya yaş grubuna uygun olmayan öneriler içerebilir. Ürün eşleştirmeleri ve barkod taramaları da otomatik yapılır; satın almadan önce cilt numarasını, baskıyı ve yaş sınırını mağaza sayfasından kontrol et.
            </p>
            <p>
              <strong>Kullanıcı içerikleri.</strong> Değerlendirmeler, yorumlar, tartışmalar, sohbet mesajları ve ilanlar onları yazan kullanıcıların görüşüdür; Mangastik&apos;in görüşünü yansıtmaz ve Mangastik tarafından önceden denetlenmez. 5651 sayılı Kanun kapsamında Mangastik bu içerikler bakımından yer sağlayıcıdır; hukuka aykırı olduğu bildirilen içerikleri inceleyip gerekirse kaldırır. Spoiler kalkanı kullanıcı işaretlemelerine dayanır ve her spoileri yakalayamayabilir.
            </p>
            <p id="sohbet-sorumluluk" className="scroll-mt-24">
              <strong>Sohbet odaları ve mesajlar.</strong> Sohbette paylaşılan her mesaj, fotoğraf, bağlantı, anket ve tepkiden, onu gönderen kullanıcı hukuken ve cezai olarak kendisi sorumludur. Mesajlar canlı yayımlanır; otomatik filtreler ve şikâyet sistemi bulunsa da her içeriğin önceden incelendiği, doğru, güvenli ya da her yaşa uygun olduğu garanti edilmez. Sohbette yazılan fiyat, indirim, stok, çıkış tarihi, satış teklifi ve tavsiyeler Mangastik&apos;in beyanı değildir; bunlara güvenerek yapılan alışverişlerden, kullanıcılar arasındaki anlaşmazlıklardan, site dışındaki yazışma ve buluşmalardan ve paylaşılan bağlantılardan doğan zararlardan, yürürlükteki mevzuatın izin verdiği ölçüde Mangastik sorumlu değildir. GIF&apos;ler üçüncü taraf bir kaynaktan gelir. Kişisel bilgilerini sohbette paylaşma; mesajlar herkese açıktır. Kurallara veya hukuka aykırı bir mesajı, mesajın menüsündeki <b>Şikâyet et</b> seçeneğiyle bildirebilirsin; Mangastik bildirilen içeriği kaldırabilir, sohbeti kilitleyebilir veya hesabı kapatabilir.
            </p>
            <p>
              <strong>İkinci el pazarı.</strong> İlanlardaki ürünler, açıklamalar ve fotoğraflar satıcılara aittir; ürünün durumu, orijinalliği ve yasal satışı satıcının sorumluluğundadır. Mangastik alıcı ile satıcıyı buluşturan aracı hizmet sağlayıcıdır, satılan ürünün sahibi veya satıcısı değildir. Kargo kodlu ödeme ve alıcı güvencesi, ücret tarifesinde açıklanan koşullar dahilinde uygulanır; elden teslim ve site dışında yapılan ödeme ve buluşmalarda bu güvence yoktur, bu işlemlerden doğan zararlardan Mangastik sorumlu tutulamaz. Yüz yüze buluşmalarda kalabalık ve güvenli yerleri tercih et.
            </p>
            <p>
              <strong>Haberler ve dış bağlantılar.</strong> Haberler ve duyurular kaynak sitelerden derlenir; içeriklerinin doğruluğu kaynaklarına aittir. Sitedeki bağlantıların yönlendirdiği üçüncü taraf sitelerin içeriği, güvenliği ve gizlilik uygulamaları üzerinde kontrolümüz yoktur.
            </p>
            <p>
              <strong>Telif ve markalar.</strong> Kapak görselleri, seri adları, logolar ve karakterler ilgili yayınevlerine, mağazalara ve hak sahiplerine aittir; yalnızca ürünü tanıtmak ve tanımlamak amacıyla gösterilir. Mangastik hiçbir yayınevi, mağaza veya hak sahibiyle resmî bir bağlantı içinde değildir ve onlar tarafından desteklenmez. Mangastik manga taraması, korsan okuma veya indirme bağlantısı barındırmaz. Hakkı sana ait bir içeriğin kaldırılmasını istersen <Link href="/iletisim" className="underline underline-offset-4">iletişim formundan</Link> bize başvurabilirsin.
            </p>
            <p>
              <strong>Hizmetin sürekliliği.</strong> Site ve özellikleri önceden haber verilmeden değiştirilebilir, askıya alınabilir veya sonlandırılabilir; kesintisiz ve hatasız çalışacağı garanti edilmez. Yürürlükteki mevzuatın izin verdiği ölçüde Mangastik, sitenin kullanımından veya kullanılamamasından, buradaki bilgilere dayanılarak verilen kararlardan ve üçüncü taraf hizmetlerden doğan doğrudan ya da dolaylı zararlardan sorumlu değildir. Bu hüküm, tüketici mevzuatından doğan ve sözleşmeyle sınırlanamayan haklarını etkilemez.
            </p>
            <p>
              <strong>Değişiklikler.</strong> Bu metin zaman zaman güncellenebilir; güncel hâli her zaman bu sayfada yer alır. Siteyi kullanmaya devam etmen güncel metni okuduğun anlamına gelir.
            </p>
          </div>

          <H>Hakların</H>
          <p>
            Hesap sayfasından hesabını ve ona bağlı bütün verileri istediğin an silebilirsin. KVKK&apos;nın 11. maddesindeki diğer hakların için <Link href="/iletisim" className="underline underline-offset-4">iletişim formundan</Link> başvurabilirsin.
          </p>
        </article>
      </PageBand>
    </>
  );
}
