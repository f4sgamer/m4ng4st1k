/**
 * Türkiye'de en çok aranan 100 manga araması ve her birinin açılış sayfası.
 *
 * Kaynak: Google ve Yandex Türkçe otomatik tamamlama önerileri (Aralık 2026, ~430 tohum sorgu × harf genişletme;
 * öneriler popülerliğe göre sıralanır). Korsan okuma ("oku", "indir"), "Manga" müzik grubu ve sitede verisi
 * olmayan mağazalar elendi. Birbirinin aynısı varyantlar (ör. "manga kitap" / "manga kitapları") ayrı sayfa
 * açmaz, `also` ile aynı sayfaya bağlanır — yinelenen ince sayfalar arama motorunda ceza sebebidir.
 *
 * `existing: true` olanların kendi özel sayfası vardır (src/app/<slug>); diğerleri src/app/[kelime] ile çizilir.
 */

export type SeriesIntent = "set" | "fiyat" | "satin-al";

export type KwKind =
  | { t: "existing" }
  | { t: "where" }
  | { t: "priceBands" }
  | { t: "catalog" }
  | { t: "popularSets" }
  | { t: "budget"; max: number }
  | { t: "buy" }
  | { t: "new" }
  | { t: "upcoming" }
  | { t: "howMuch" }
  | { t: "gift" }
  | { t: "firstVolumes" }
  | { t: "store"; store: string; name: string }
  | { t: "best" }
  | { t: "byGenre" }
  | { t: "beginner" }
  | { t: "short" }
  | { t: "long" }
  | { t: "completed" }
  | { t: "single" }
  | { t: "kids" }
  | { t: "anime" }
  | { t: "genre"; genre: string; name: string }
  | { t: "theme"; terms: string[]; name: string }
  | { t: "publisher"; publisher: string; name: string }
  | { t: "publishers" }
  | { t: "guide"; topic: "nedir" | "nasil-okunur" | "manhwa" | "yas" }
  | { t: "series"; slugs: string[]; name: string; intent: SeriesIntent };

export type KwGroup = "Fiyat ve satın alma" | "Kitapçılar" | "Manga önerileri" | "Türlere göre" | "Konulara göre" | "Yayınevleri" | "Rehberler" | "Seriler";

export type SeoKeyword = {
  slug: string;
  /** Ana hedef arama ifadesi. */
  keyword: string;
  /** Aynı sayfaya bağlanan yakın aramalar (meta keywords + site içi arama yönlendirmesi). */
  also: string[];
  title: string;
  h1: string;
  description: string;
  intro: string;
  group: KwGroup;
  kind: KwKind;
};

type Def = Omit<SeoKeyword, "also" | "group"> & { also?: string[] };
const g = (group: KwGroup, defs: Def[]): SeoKeyword[] => defs.map((d) => ({ also: [], ...d, group }));

const genre = (slug: string, name: string, keyword: string, also: string[], intro: string): Def => ({
  slug: `${slug}-manga-onerileri`,
  keyword,
  also,
  title: `En İyi ${name} Manga Önerileri — Türkçe ${name} Mangaları ve Fiyatları`,
  h1: `${name} manga önerileri`,
  description: `En iyi Türkçe ${name.toLocaleLowerCase("tr")} manga önerileri: popülerliğe göre sıralı seriler, kaç cilt oldukları, bitip bitmedikleri ve her cildin en ucuz fiyatı.`,
  intro,
  kind: { t: "genre", genre: slug, name },
});

const theme = (slug: string, name: string, terms: string[], keyword: string, also: string[], intro: string): Def => ({
  slug,
  keyword,
  also,
  title: `${name} Manga Önerileri — Türkçe ${name} Konulu Mangalar`,
  h1: `${name} konulu manga önerileri`,
  description: `${name} konulu en iyi Türkçe mangalar: seri listesi, cilt sayıları ve kitapçılardaki en ucuz fiyatlar.`,
  intro,
  kind: { t: "theme", terms, name },
});

const publisher = (slug: string, pub: string, name: string, also: string[]): Def => ({
  slug,
  keyword: `${name.toLocaleLowerCase("tr")} manga`,
  also,
  title: `${name} Mangaları — Tüm Seriler ve En Ucuz Fiyatlar`,
  h1: `${name} mangaları`,
  description: `${name} yayınevinin Türkçe yayımladığı tüm manga serileri: cilt sayıları, tamamlanan seriler ve her cildin kitapçılardaki en ucuz fiyatı.`,
  intro: `${name} tarafından Türkçe yayımlanan mangaların tam listesi. Her serinin kaç cildinin stokta olduğunu, cilt başı ortalama fiyatını ve tüm seriyi en ucuza toplamanın maliyetini görebilirsin.`,
  kind: { t: "publisher", publisher: pub, name },
});

const store = (slug: string, st: string, name: string, loc: string, gen: string, also: string[]): Def => ({
  slug,
  keyword: `${name.toLocaleLowerCase("tr")} manga fiyatları`,
  also,
  title: `${name} Manga Fiyatları — ${loc} En Ucuz Olan Mangalar`,
  h1: `${name} manga fiyatları`,
  description: `${name} manga fiyatları diğer kitapçılarla karşılaştırmalı: ${gen} en ucuz teklifi verdiği Türkçe manga ciltleri ve mağazanın genel durumu. Her gün güncellenir.`,
  intro: `${loc} manga fiyatlarını tek başına değil, diğer kitapçılarla karşılaştırarak gösteriyoruz. Aşağıdaki ciltlerde şu an en ucuz teklif ${loc}. Mangastik bağımsız bir fiyat karşılaştırma sitesidir; ${name} ile bir bağı yoktur.`,
  kind: { t: "store", store: st, name },
});

const series = (slug: string, name: string, slugs: string[], intent: SeriesIntent, keyword: string, also: string[]): Def => {
  const t = {
    set: { title: `${name} Manga Seti — Tüm Türkçe Ciltler ve Set Fiyatı`, h1: `${name} manga seti` },
    fiyat: { title: `${name} Manga Fiyatları — Türkçe Ciltler ve En Ucuz Fiyat`, h1: `${name} manga fiyatları` },
    "satin-al": { title: `${name} Manga Satın Al — Türkçe Ciltler En Ucuz Nerede?`, h1: `${name} manga satın al` },
  }[intent];
  return {
    slug,
    keyword,
    also,
    ...t,
    description: `${name} Türkçe manga: kaç cilt olduğu, her cildin kitapçılardaki en ucuz fiyatı, stok durumu ve tüm seriyi en ucuza tamamlamanın toplam maliyeti. Fiyatlar her gün güncellenir.`,
    intro: `${name} mangasını almadan önce bak: Türkiye'de çıkan tüm ciltleri, her cilt için en ucuz kitapçıyı ve setin toplam fiyatını tek sayfada topladık.`,
    kind: { t: "series", slugs, name, intent },
  };
};

export const SEO_KEYWORDS: SeoKeyword[] = [
  ...g("Fiyat ve satın alma", [
    {
      slug: "en-ucuz-manga", keyword: "en ucuz manga", also: ["en ucuz mangalar", "en ucuz manga fiyatları", "ucuz manga", "en uygun manga", "uygun fiyatlı manga"],
      title: "En Ucuz Manga Fiyatları", h1: "En ucuz manga fiyatları", description: "", intro: "", kind: { t: "existing" },
    },
    {
      slug: "manga-fiyatlari", keyword: "manga fiyatları", also: ["manga fiyatları türkçe", "manga fiyatları 2026", "güncel manga fiyatları", "ortalama manga fiyatları", "manga fiyat", "manga fiyatı"],
      title: "Manga Fiyatları", h1: "Manga fiyatları", description: "", intro: "", kind: { t: "existing" },
    },
    {
      slug: "indirimli-manga", keyword: "indirimli manga", also: ["manga indirim", "indirimli mangalar", "manga kampanya", "manga indirimleri"],
      title: "İndirimli Mangalar", h1: "İndirimli mangalar", description: "", intro: "", kind: { t: "existing" },
    },
    {
      slug: "manga-setleri", keyword: "manga seti", also: ["manga setleri", "manga set fiyatları", "en ucuz manga seti"],
      title: "Manga Setleri", h1: "Manga setleri", description: "", intro: "", kind: { t: "existing" },
    },
    {
      slug: "en-ucuz-manga-nereden-alinir", keyword: "en ucuz manga nereden alınır",
      also: ["ucuz manga nereden alınır", "manga nereden alınır", "türkçe manga nereden alınır", "manga kitapları nereden alınır", "ucuza manga nereden alınır", "manga satan kitap evleri"],
      title: "En Ucuz Manga Nereden Alınır? Kitapçı Karşılaştırması",
      h1: "En ucuz manga nereden alınır?",
      description: "En ucuz manga nereden alınır? Türkiye'deki kitapçıların manga fiyatlarını her gün karşılaştırıyoruz: hangi mağaza kaç ciltte en ucuz, kargo dahil en uygun teklif ve şu an en ucuza satılan ciltler.",
      intro: "Kısa cevap: tek bir mağaza her zaman en ucuz değil. Aynı cilt bir kitapçıda indirimdeyken diğerinde liste fiyatında olabilir. Aşağıda her kitapçının kaç ciltte en ucuz teklifi verdiğini ve bugün en ucuza satılan ciltleri görebilirsin.",
      kind: { t: "where" },
    },
    {
      slug: "manga-kitap-fiyatlari", keyword: "manga kitap fiyatları", also: ["manga kitapları fiyatları", "manga kitap fiyatı", "manga kitabı fiyatları"],
      title: "Manga Kitap Fiyatları — Fiyat Aralıklarına Göre Türkçe Mangalar",
      h1: "Manga kitap fiyatları",
      description: "Türkçe manga kitap fiyatları fiyat aralıklarına göre: 150 TL altı, 150–200 TL, 200–250 TL ve üstü ciltler kaç tane, her aralıkta hangi mangalar var. Kitapçılardan her gün güncellenir.",
      intro: "Manga kitap fiyatları yayınevine, cilt kalınlığına ve baskı türüne göre değişir. Stoktaki tüm Türkçe manga ciltlerini en ucuz fiyatlarına göre aralıklara ayırdık; bütçene uyan ciltleri doğrudan bulabilirsin.",
      kind: { t: "priceBands" },
    },
    {
      slug: "manga-kitaplari", keyword: "manga kitapları", also: ["manga kitap", "manga kitaplar", "türkçe manga kitapları", "manga kitabı", "türkçe mangalar", "manga kitapları anime", "anime manga kitapları"],
      title: "Manga Kitapları — Türkçe Manga Kitapları ve Fiyatları",
      h1: "Manga kitapları",
      description: "Türkçe manga kitapları: en popüler manga serileri, cilt sayıları, yayınevleri ve her cildin kitapçılardaki en ucuz fiyatı tek listede.",
      intro: "Türkiye'de yayımlanan manga kitaplarının en popülerleri burada. Her serinin kaç cilt olduğunu, hangi yayınevinden çıktığını ve en ucuz nereden alınacağını görebilirsin.",
      kind: { t: "catalog" },
    },
    {
      slug: "manga-kitap-seti", keyword: "manga kitap seti", also: ["manga kitap serileri", "manga kitap seti fiyatları", "manga serisi kitap", "manga kitap serisi"],
      title: "Manga Kitap Seti — Popüler Serilerin Set Fiyatları",
      h1: "Manga kitap seti fiyatları",
      description: "Popüler manga kitap setleri ve fiyatları: Naruto, One Piece, Death Note, Berserk gibi serileri baştan sona almanın toplam maliyeti, her cildin en ucuz fiyatıyla.",
      intro: "Hazır kutu set yerine ciltleri ayrı ayrı en ucuz kitapçıdan toplamak çoğu zaman daha ucuzdur. En popüler serilerin bugünkü set maliyetini hesapladık.",
      kind: { t: "popularSets" },
    },
    {
      slug: "ucuz-manga-kitaplari", keyword: "ucuz manga kitapları", also: ["ucuz manga al", "ucuz manga kitabı", "150 tl altı manga"],
      title: "Ucuz Manga Kitapları — 150 TL Altındaki Türkçe Mangalar",
      h1: "Ucuz manga kitapları",
      description: "150 TL ve altına satılan ucuz Türkçe manga kitapları: stokta olan ciltler, en ucuz kitapçı ve fiyat geçmişi. Liste her gün kendiliğinden güncellenir.",
      intro: "Bütçen kısıtlıysa buradan başla: şu an 150 TL ve altına satılan, stokta olan Türkçe manga ciltleri.",
      kind: { t: "budget", max: 15000 },
    },
    {
      slug: "turkce-manga-satin-al", keyword: "türkçe manga satın al", also: ["manga satın al", "manga satın al türkçe", "manga al", "manga alışveriş", "manga kitap satın al", "kitap manga alışveriş"],
      title: "Türkçe Manga Satın Al — En Ucuz Kitapçıyı Karşılaştır",
      h1: "Türkçe manga satın al",
      description: "Türkçe manga satın almadan önce fiyatları karşılaştır: en popüler ciltlerin tüm kitapçılardaki en ucuz fiyatı, kargo dahil toplam ve stok durumu.",
      intro: "Manga satın alırken aynı cildi farklı kitapçılarda farklı fiyatlarla bulabilirsin. En çok alınan Türkçe manga ciltlerinin bugünkü en ucuz tekliflerini listeledik; ciltlere tıklayıp tüm mağazaları yan yana görebilirsin.",
      kind: { t: "buy" },
    },
    {
      slug: "yeni-cikan-mangalar", keyword: "yeni çıkan mangalar", also: ["yeni çıkan manga", "türkçe manga yeni", "yeni mangalar", "türkçe manga güncel"],
      title: "Yeni Çıkan Mangalar — Bu Ay Çıkan Türkçe Mangalar",
      h1: "Yeni çıkan mangalar",
      description: "Yeni çıkan Türkçe mangalar: son çıkan ciltler, çıkış tarihleri ve kitapçılardaki en ucuz fiyatları. Liste her gün güncellenir.",
      intro: "Türkiye'de son çıkan manga ciltleri, çıkış tarihine göre en yeniden eskiye. Takip ettiğin serinin yeni cildi çıktı mı buradan bakabilirsin.",
      kind: { t: "new" },
    },
    {
      slug: "manga-cikis-tarihleri", keyword: "manga çıkış tarihi", also: ["manga çıkış tarihleri", "manga ne zaman çıkacak", "ön sipariş manga", "yakında çıkacak mangalar"],
      title: "Manga Çıkış Tarihleri — Yakında Çıkacak Türkçe Mangalar",
      h1: "Manga çıkış tarihleri",
      description: "Yakında çıkacak Türkçe mangaların çıkış tarihleri ve ön siparişe açılan ciltler. Yeni cilt ne zaman çıkacak sorusunun cevabı burada.",
      intro: "Ön siparişe açılmış veya çıkış tarihi açıklanmış Türkçe manga ciltleri, en yakın tarihten başlayarak. Aylık görünüm için çıkış takvimine de bakabilirsin.",
      kind: { t: "upcoming" },
    },
    {
      slug: "manga-kac-tl", keyword: "manga kaç tl", also: ["manga kitap kaç tl", "bir manga kaç tl", "manga ne kadar", "manga kitabı kaç para"],
      title: "Manga Kaç TL? Popüler Serilerin 1. Cilt Fiyatları",
      h1: "Manga kaç TL?",
      description: "Bir manga kaç TL? Güncel ortalama cilt fiyatı ve en popüler serilerin 1. cildinin bugünkü en ucuz fiyatı. Kitapçılardan her gün güncellenir.",
      intro: "Bir mangaya başlamak için çoğu zaman ilk cilt yeterli. En popüler serilerin 1. ciltlerinin bugünkü en ucuz fiyatlarını ve genel ortalamayı aşağıda bulabilirsin.",
      kind: { t: "howMuch" },
    },
    {
      slug: "hediyelik-manga", keyword: "manga hediye", also: ["manga hediyelik", "hediye manga", "hediye manga seti", "manga sevene hediye"],
      title: "Hediyelik Manga Önerileri — Manga Sevene Ne Alınır?",
      h1: "Hediyelik manga önerileri",
      description: "Manga sevene hediye: kısa ve tamamlanmış seriler, uygun fiyatlı setler ve popüler ilk ciltler. Bütçene göre hediyelik manga önerileri.",
      intro: "Hediye için en güvenli seçim kısa ve bitmiş bir seri ya da popüler bir serinin ilk cildidir. Bütçe dostu ve tamamı stokta olan setleri seçtik.",
      kind: { t: "gift" },
    },
    {
      slug: "manga-1-cilt", keyword: "manga 1. cilt", also: ["manga ilk cilt", "1. cilt manga", "mangaların ilk ciltleri"],
      title: "Manga 1. Ciltleri — Popüler Serilerin İlk Ciltleri ve Fiyatları",
      h1: "Popüler mangaların 1. ciltleri",
      description: "Yeni bir seriye başlamak için popüler Türkçe mangaların 1. ciltleri: stok durumu ve kitapçılardaki en ucuz fiyatları.",
      intro: "Bir seriyi denemenin en ucuz yolu ilk cildi almak. En çok okunan serilerin 1. ciltlerini topladık.",
      kind: { t: "firstVolumes" },
    },
  ]),

  ...g("Kitapçılar", [
    store("dr-manga-fiyatlari", "dr", "D&R", "D&R'da", "D&R'ın", ["manga fiyatları d&r", "d&r manga", "dr manga", "d&r manga fiyatları"]),
    store("kitapyurdu-manga-fiyatlari", "kitapyurdu", "Kitapyurdu", "Kitapyurdu'nda", "Kitapyurdu'nun", ["kitapyurdu manga", "manga kitapyurdu"]),
    store("idefix-manga-fiyatlari", "idefix", "idefix", "idefix'te", "idefix'in", ["idefix manga", "manga idefix"]),
    store("kitapsec-manga-fiyatlari", "kitapsec", "Kitapseç", "Kitapseç'te", "Kitapseç'in", ["kitapseç manga"]),
    store("kitap-ambari-manga-fiyatlari", "kitap-ambari", "Kitap Ambarı", "Kitap Ambarı'nda", "Kitap Ambarı'nın", ["kitap ambarı manga"]),
  ]),

  ...g("Manga önerileri", [
    {
      slug: "en-iyi-mangalar", keyword: "en iyi mangalar",
      also: ["en iyi manga", "en iyi manga serileri", "en iyi manga listesi", "en iyi manga sıralaması", "en iyi manga kitapları", "en iyi manga hangisi", "en iyi manga serisi", "en iyi manga önerileri"],
      title: "En İyi Mangalar — Türkçe Çıkan En İyi Manga Serileri Listesi",
      h1: "En iyi mangalar",
      description: "Türkçe yayımlanan en iyi manga serileri listesi: okurların en çok ilgi gösterdiği seriler, kaç cilt oldukları, bitip bitmedikleri ve en ucuz fiyatları.",
      intro: "Türkiye'de en çok ilgi gören manga serilerini popülerliğe göre sıraladık. Her serinin konusunu, cilt sayısını ve en ucuza nereden alınacağını aşağıda bulabilirsin.",
      kind: { t: "best" },
    },
    {
      slug: "manga-onerileri", keyword: "manga önerileri",
      also: ["manga önerisi", "manga tavsiye", "manga tavsiyeleri", "türkçe manga önerileri", "manga kitap önerileri", "okunacak manga önerileri", "manga serisi önerileri", "manga önerileri kitap", "manga önerisi türkçe"],
      title: "Manga Önerileri — Türlere Göre Okunacak En İyi Mangalar",
      h1: "Manga önerileri",
      description: "Ne okusam diyenlere türlere göre manga önerileri: aksiyon, romantik, korku, komedi, dram, fantastik ve daha fazlası. Her türün en iyi Türkçe mangaları ve fiyatları.",
      intro: "Her türden en çok sevilen Türkçe mangaları seçtik. Bir tür seç, ilk üç seriye göz at; beğendiğin türün tüm listesine tek tıkla geç.",
      kind: { t: "byGenre" },
    },
    {
      slug: "yeni-baslayanlar-icin-manga-onerileri", keyword: "yeni başlayanlar için manga önerileri", also: ["yeni başlayanlar için manga", "ilk okunacak manga", "mangaya nereden başlanır"],
      title: "Yeni Başlayanlar İçin Manga Önerileri — İlk Okunacak Mangalar",
      h1: "Yeni başlayanlar için manga önerileri",
      description: "Mangaya yeni başlayanlar için öneriler: popüler, çok uzun olmayan ve tamamlanmış seriler. Kaç cilt oldukları ve toplam fiyatlarıyla.",
      intro: "Manga okumaya yeni başlıyorsan çok uzun serilerle değil, 12 cildi geçmeyen ve hikâyesi bitmiş popüler serilerle başlamanı öneririz. Hem bütçeyi zorlamaz hem de sonunu okuyabilirsin.",
      kind: { t: "beginner" },
    },
    {
      slug: "kisa-manga-serileri", keyword: "kısa manga serileri", also: ["kısa mangalar", "kısa manga önerileri", "kısa manga"],
      title: "Kısa Manga Serileri — 5 Cilt ve Altı Türkçe Mangalar",
      h1: "Kısa manga serileri",
      description: "5 cilt ve altındaki kısa Türkçe manga serileri: bir haftasonunda bitirebileceğin mangalar, toplam fiyatlarıyla.",
      intro: "Uzun bir seriye bağlanmak istemiyorsan, 5 cilt veya daha kısa olan bu serilerle bir hikâyeyi baştan sona hızlıca okuyabilirsin.",
      kind: { t: "short" },
    },
    {
      slug: "uzun-manga-onerileri", keyword: "uzun manga önerileri", also: ["manga önerileri uzun bölümlü", "uzun manga serileri", "uzun mangalar"],
      title: "Uzun Manga Önerileri — 20 Cildi Aşan Türkçe Manga Serileri",
      h1: "Uzun manga önerileri",
      description: "Uzun soluklu manga önerileri: Türkçe'de 20 cildi aşan seriler, toplam maliyetleri ve cilt başı en ucuz fiyatlarıyla.",
      intro: "Uzun süre seninle kalacak bir hikâye arıyorsan Türkiye'de 20'den fazla cildi çıkmış serilere bak. Cilt başı fiyatı düşük olanlar uzun vadede ciddi tasarruf sağlar.",
      kind: { t: "long" },
    },
    {
      slug: "bitmis-mangalar", keyword: "bitmiş mangalar", also: ["bitmiş mangalar türkçe", "tamamlanmış manga serileri", "bitmiş manga", "biten mangalar"],
      title: "Bitmiş Mangalar — Türkçe'de Tamamlanmış Manga Serileri",
      h1: "Bitmiş mangalar",
      description: "Türkçe'de tamamlanmış manga serileri: devamını beklemeden sonuna kadar okuyabileceğin bitmiş mangalar, cilt sayıları ve set fiyatları.",
      intro: "Devamını yıllarca beklemek istemeyenler için hikâyesi bitmiş seriler. Hepsi tamamlanmış olarak işaretli; set maliyetlerini her cildin en ucuz fiyatıyla hesapladık.",
      kind: { t: "completed" },
    },
    {
      slug: "tek-ciltlik-mangalar", keyword: "tek ciltlik manga", also: ["tek ciltlik mangalar", "tek cilt manga", "tek ciltlik manga önerileri"],
      title: "Tek Ciltlik Mangalar — Tek Kitapta Biten Türkçe Mangalar",
      h1: "Tek ciltlik mangalar",
      description: "Tek kitapta biten Türkçe mangalar: tek ciltlik hikâyeler, öykü derlemeleri ve fiyatları.",
      intro: "Bir oturuşta okunup biten mangalar. Mangayı denemek ya da hediye etmek için ideal.",
      kind: { t: "single" },
    },
    {
      slug: "cocuklar-icin-manga-onerileri", keyword: "çocuklar için manga önerileri",
      also: ["çocuklar için manga kitap önerileri", "çocuk manga kitapları", "manga önerileri 12 yaş", "manga önerileri 11 yaş", "manga önerileri 13 yaş", "manga kitap çocuk"],
      title: "Çocuklar İçin Manga Önerileri — Çocuğa Uygun Türkçe Mangalar",
      h1: "Çocuklar için manga önerileri",
      description: "Çocuklar ve gençler için manga önerileri: komedi, macera, spor ve günlük yaşam türünde, korku ve yetişkin içerikli türleri içermeyen Türkçe mangalar.",
      intro: "Korku, psikolojik gerilim ve yetişkinlere yönelik (seinen) türleri dışarıda bıraktık; komedi, macera, spor ve günlük yaşam türündeki popüler serileri listeledik. Yine de her ailenin ölçütü farklıdır; seri sayfasındaki konu özetine göz atmanı öneririz.",
      kind: { t: "kids" },
    },
    {
      slug: "anime-devami-manga", keyword: "anime devamı manga", also: ["animeden sonra manga", "anime devamı hangi ciltten", "anime bitti manga nereden devam"],
      title: "Anime Devamı Manga — Animeden Sonra Hangi Ciltten Devam Edilir?",
      h1: "Anime bitti, mangaya hangi ciltten devam edilir?",
      description: "Animeyi bitirdin, devamı için mangaya hangi ciltten başlamalısın? Popüler animelerin Türkçe manga devam ciltleri ve en ucuz fiyatları.",
      intro: "Animesi biten ya da yeni sezonu beklenen serilerde hikâyeye mangadan devam edebilirsin. Her seri için animenin bittiği yere denk gelen Türkçe cildi işaretledik.",
      kind: { t: "anime" },
    },
  ]),

  ...g("Türlere göre", [
    genre("romantik", "Romantik", "romantik manga önerileri", ["romantik manga", "manga önerileri romantik", "romantik manga önerileri türkçe", "en iyi romantik manga", "türkçe manga romantik"], "Aşk hikâyeleri, okul romantizmi ve romantik komediler: Türkçe yayımlanan en sevilen romantik mangalar."),
    genre("korku", "Korku", "korku manga önerileri", ["korku mangaları", "korku mangası", "türkçe korku manga önerileri", "manga önerileri korku", "korku manga önerisi"], "Junji Ito klasiklerinden doğaüstü dehşete: Türkçe okuyabileceğin en iyi korku mangaları."),
    genre("aksiyon", "Aksiyon", "aksiyon manga önerileri", ["aksiyon manga", "manga önerileri aksiyon", "dövüş manga önerileri"], "Savaşlar, dövüşler ve nefes kesen sahneler: Türkçe aksiyon mangalarının en popülerleri."),
    genre("komedi", "Komedi", "komedi manga önerileri", ["komedi manga", "manga önerileri komedi", "komik manga"], "Gülmek isteyenlere: Türkçe yayımlanan en sevilen komedi mangaları."),
    genre("dram", "Dram", "dram manga önerileri", ["dram manga", "dramatik manga"], "Duygusal ve karakter odaklı hikâyeler: Türkçe dram mangalarının en iyileri."),
    genre("fantastik", "Fantastik", "fantastik manga önerileri", ["fantastik manga", "manga önerileri fantastik"], "Büyü, ejderhalar ve başka dünyalar: Türkçe fantastik mangaların en popülerleri."),
    genre("isekai", "Isekai", "isekai manga önerileri", ["isekai manga", "en iyi isekai manga", "başka dünyaya gitme manga"], "Başka bir dünyada yeniden doğan kahramanlar: Türkçe isekai mangaları."),
    genre("seinen", "Seinen", "seinen manga önerileri", ["seinen manga", "yetişkin manga"], "Yetişkin okura yönelik, daha karanlık ve olgun hikâyeler: Türkçe seinen mangalar."),
    genre("shonen", "Shonen", "shonen manga önerileri", ["shonen manga", "shonen mangaları"], "Arkadaşlık, azim ve büyük maceralar: Türkçe shonen mangaların en sevilenleri."),
    genre("shoujo", "Shoujo", "shoujo manga önerileri", ["shoujo manga", "shojo manga"], "Duygusal ilişkiler ve romantizm ağırlıklı: Türkçe shoujo mangaları."),
    genre("psikolojik", "Psikolojik", "psikolojik manga önerileri", ["psikolojik manga", "psikolojik gerilim manga"], "Zihin oyunları ve ahlaki ikilemler: Türkçe psikolojik mangalar."),
    genre("spor", "Spor", "spor manga önerileri", ["spor manga", "spor mangaları"], "Voleyboldan futbola, basketboldan boksa: Türkçe spor mangaları."),
    genre("bilim-kurgu", "Bilim Kurgu", "bilim kurgu manga önerileri", ["bilim kurgu manga", "sci-fi manga"], "Gelecek, teknoloji ve uzay: Türkçe bilim kurgu mangaları."),
    genre("gizem", "Gizem", "gizem manga önerileri", ["gizem manga", "dedektif manga"], "Çözülmeyi bekleyen sırlar ve dedektif hikâyeleri: Türkçe gizem mangaları."),
    genre("gerilim", "Gerilim", "gerilim manga önerileri", ["gerilim manga", "thriller manga"], "Sayfayı çevirmeden duramayacağın Türkçe gerilim mangaları."),
    genre("tarihi", "Tarihi", "tarihi manga önerileri", ["tarihi manga", "samuray manga", "viking manga"], "Vikinglerden samuraylara: tarihi dönemlerde geçen Türkçe mangalar."),
    genre("macera", "Macera", "macera manga önerileri", ["macera manga", "macera mangaları"], "Keşif, yolculuk ve hazine avı: Türkçe macera mangaları."),
    genre("dogaustu", "Doğaüstü", "doğaüstü manga önerileri", ["doğaüstü manga", "iblis manga", "hayalet manga"], "İblisler, ruhlar ve lanetler: Türkçe doğaüstü mangalar."),
    genre("gunluk-yasam", "Günlük Yaşam", "günlük yaşam manga önerileri", ["günlük yaşam manga", "slice of life manga"], "Sakin, sıcak ve gündelik hikâyeler: Türkçe günlük yaşam (slice of life) mangaları."),
  ]),

  ...g("Konulara göre", [
    theme("futbol-manga-onerileri", "Futbol", ["futbol"], "futbol manga önerileri", ["futbol manga", "futbol mangası"], "Sahada geçen rekabet ve takım ruhu: Türkçe futbol mangaları."),
    theme("vampir-manga-onerileri", "Vampir", ["vampir"], "vampir manga önerileri", ["vampir manga", "türkçe manga vampir"], "Gecenin yaratıkları: vampir konulu Türkçe mangalar."),
    theme("intikam-manga-onerileri", "İntikam", ["intikam"], "intikam manga önerileri", ["manga önerileri intikam konusu", "intikam konulu manga"], "Haksızlığa uğrayan kahramanların intikam yolculuğu: Türkçe intikam mangaları."),
    theme("okul-manga-onerileri", "Okul", ["okul", "lise"], "okul manga önerileri", ["okul mangaları", "türkçe manga romantik okul", "lise manga"], "Sınıflar, kulüpler ve lise hayatı: okulda geçen Türkçe mangalar."),
    theme("zombi-manga-onerileri", "Zombi", ["zombi"], "zombi manga önerileri", ["zombi manga", "zombi mangaları"], "Kıyamet sonrası hayatta kalma: zombi konulu Türkçe mangalar."),
    theme("basketbol-manga-onerileri", "Basketbol", ["basketbol"], "basketbol manga önerileri", ["basketbol manga", "basketbol mangası"], "Potanın altındaki rekabet: basketbol konulu Türkçe mangalar."),
  ]),

  ...g("Yayınevleri", [
    publisher("gerekli-seyler-manga", "gerekli-seyler", "Gerekli Şeyler", ["gerekli şeyler mangaları", "gerekli şeyler yayınları manga"]),
    publisher("komikseyler-manga", "komikseyler", "Komikşeyler", ["komik şeyler manga", "komikşeyler mangaları"]),
    publisher("marmara-cizgi-manga", "marmara-cizgi", "Marmara Çizgi", ["marmara çizgi mangaları"]),
    publisher("akilcelen-manga", "akil-celen", "Akılçelen", ["akılçelen kitaplar manga", "akıl çelen manga"]),
    publisher("athica-manga", "athica", "Athica", ["athica mangaları", "athica yayınları manga"]),
    publisher("kayip-kita-manga", "kayip-kita", "Kayıp Kıta", ["kayıp kıta mangaları", "kayıp kıta yayınları manga"]),
    publisher("tokyo-manga-yayinevi", "tokyo-manga", "Tokyo Manga", ["tokyo manga yayınevi", "tokyo manga mangaları"]),
    publisher("aile-yayinlari-manga", "aile-yayinlari", "Aile Yayınları", ["manga seti aile yayınları", "aile yayınları manga seti"]),
  ]),

  ...g("Rehberler", [
    {
      slug: "manga-nedir", keyword: "manga nedir",
      also: ["manga kitap nedir", "manga ne demek", "manga kitapları nedir", "manga kitap türü nedir", "manga kitap ne demek", "manga nasıl bir kitap", "manga kitap mıdır", "manga kitabı nedir"],
      title: "Manga Nedir? Manga Kitap Ne Demek, Nasıl Okunur?",
      h1: "Manga nedir?",
      description: "Manga nedir, ne demek? Japon çizgi romanı mangayı, türlerini (shonen, seinen, shoujo), cilt yapısını ve Türkiye'de nereden en ucuza alınacağını anlatan kısa rehber.",
      intro: "Manga, Japonya'da ortaya çıkmış çizgi roman türüdür. Aşağıda mangayı diğer çizgi romanlardan ayıran özellikleri, türlerini ve Türkçe mangalara nereden başlayabileceğini anlattık.",
      kind: { t: "guide", topic: "nedir" },
    },
    {
      slug: "manga-nasil-okunur", keyword: "manga nasıl okunur", also: ["manga sağdan sola mı okunur", "manga okuma yönü", "manga nasıl okunmalı"],
      title: "Manga Nasıl Okunur? Sağdan Sola Okuma Rehberi",
      h1: "Manga nasıl okunur?",
      description: "Manga nasıl okunur? Sağdan sola okuma yönü, panel ve konuşma balonu sırası, ses efektleri ve yeni başlayanlar için ipuçları.",
      intro: "İlk kez manga açan herkes aynı şeyi sorar: nereden başlıyorum? Kısa cevap: sağdan sola. Ayrıntılar ve ipuçları aşağıda.",
      kind: { t: "guide", topic: "nasil-okunur" },
    },
    {
      slug: "manga-ve-manhwa-farki", keyword: "manga ve manhwa farkı", also: ["manga ve manhwa arasındaki fark nedir", "manhwa nedir", "manga manhwa farkı", "manga ve manwha arasındaki fark nedir"],
      title: "Manga ve Manhwa Arasındaki Fark Nedir?",
      h1: "Manga ve manhwa arasındaki fark",
      description: "Manga ve manhwa arasındaki farklar: köken, okuma yönü, renk, yayın biçimi ve Türkçe basılan örnekler.",
      intro: "Manga Japon, manhwa Kore çizgi romanıdır; ama farklar bununla sınırlı değil. Okuma yönünden renklendirmeye kadar temel farkları özetledik.",
      kind: { t: "guide", topic: "manhwa" },
    },
    {
      slug: "manga-kac-yas-icin-uygun", keyword: "manga kitapları kaç yaş için uygundur", also: ["manga kitap kaç yaş için", "manga kaç yaş için uygun", "manga kitapları zararlı mı", "manga çocuklar için uygun mu"],
      title: "Manga Kitapları Kaç Yaş İçin Uygundur? Ebeveyn Rehberi",
      h1: "Manga kitapları kaç yaş için uygundur?",
      description: "Manga kitapları kaç yaş için uygun, zararlı mı? Shonen, shoujo, seinen ayrımı, yaş etiketleri ve çocuklara uygun Türkçe manga önerileri.",
      intro: "Manga bir tür değil bir anlatım biçimidir: içinde çocuk kitabı da var, yalnızca yetişkinlere yönelik seriler de. Yaşa uygun seçim için bilmen gerekenler aşağıda.",
      kind: { t: "guide", topic: "yas" },
    },
    {
      slug: "turkce-manga-yayinevleri", keyword: "türkçe manga yayınevleri", also: ["türkçe manga basan yayınevleri", "manga yayınevi", "manga yayınevleri", "manga basan yayınevleri"],
      title: "Türkçe Manga Basan Yayınevleri — Tüm Yayınevleri ve Serileri",
      h1: "Türkçe manga basan yayınevleri",
      description: "Türkiye'de manga basan yayınevleri: Gerekli Şeyler, Komikşeyler, Marmara Çizgi, Akılçelen, Athica, Kayıp Kıta ve diğerleri; seri sayıları ve en ucuz fiyatlar.",
      intro: "Türkiye'de manga yayımlayan tüm yayınevlerini, kaç seri ve cilt bastıklarını ve cilt başı ortalama fiyatlarını listeledik.",
      kind: { t: "publishers" },
    },
  ]),

  ...g("Seriler", [
    {
      ...theme("junji-ito-mangalari", "Junji Ito", ["junji"], "junji ito manga", ["junji ito manga satın al", "junji ito mangaları", "junji ito türkçe"], "Japon korku ustası Junji Ito'nun Türkçe yayımlanan tüm kitapları; her birinin kitapçılardaki en ucuz fiyatıyla."),
      title: "Junji Ito Mangaları — Türkçe Tüm Kitapları ve Fiyatları",
      h1: "Junji Ito mangaları",
      description: "Junji Ito'nun Türkçe yayımlanan mangaları: Uzumaki, Gyo, Tomie ve başyapıt seçkileri; cilt sayıları ve kitapçılardaki en ucuz fiyatlar.",
    },
    series("death-note-manga-seti", "Death Note", ["olum-defteri-death-note", "death-note-l-dunyayi-degistir", "death-note-short-stories-kisa-oykuler"], "set", "death note manga seti",
      ["death note manga seti satın al", "manga fiyatları death note", "death note manga türkçe", "death note manga fiyat", "death note manga cilt sayısı", "death note manga satın al", "ölüm defteri manga"]),
    series("berserk-manga-fiyatlari", "Berserk", ["berserk", "berserk-gerekli-seyler"], "fiyat", "berserk manga fiyatları",
      ["berserk manga satın al", "berserk manga kaç kitap", "berserk türkçe manga kaç cilt", "berserk manga seti", "berserk manga satın al türkçe"]),
    series("naruto-manga-seti", "Naruto", ["naruto"], "set", "naruto manga seti",
      ["naruto manga fiyatları", "naruto manga seti kaç cilt", "naruto manga kaç kitap", "naruto manga satın al", "naruto manga seti türkçe"]),
    series("one-piece-manga-satin-al", "One Piece", ["one-piece"], "satin-al", "one piece manga satın al",
      ["one piece manga türkçe satın al", "one piece manga türkçe", "one piece manga kaç cilt", "manga kitap one piece"]),
    series("attack-on-titan-manga", "Attack on Titan (Titana Saldırı)", ["titana-saldiri", "titana-saldiri-cokusten-once", "titana-saldiri-kayip-kizlar", "titana-saldiri-pismanlik-yok"], "satin-al", "attack on titan manga",
      ["attack on titan manga satın al", "attack on titan manga kaç kitap", "attack on titan manga kaç cilt", "attack on titan manga seti satın al", "titana saldırı manga"]),
    series("jujutsu-kaisen-manga", "Jujutsu Kaisen", ["jujutsu-kaisen"], "satin-al", "jujutsu kaisen manga satın al",
      ["jujutsu kaisen manga satın al türkçe", "jjk manga fiyatları", "jjk manga seti", "türkçe manga jujutsu kaisen", "manga kitap jujutsu kaisen", "jujutsu kaisen manga"]),
    series("demon-slayer-manga", "Demon Slayer (İblis Keser)", ["iblis-keser"], "satin-al", "demon slayer manga satın al",
      ["demon slayer manga seti", "demon slayer manga serisi kaç kitap", "demon slayer manga türkçe", "iblis keser manga satın al", "demon slayer manga"]),
    series("chainsaw-man-manga", "Chainsaw Man", ["chainsaw-man"], "satin-al", "chainsaw man manga satın al", ["chainsaw man manga seti", "chainsaw man manga türkçe", "chainsaw man manga"]),
    series("bleach-manga-fiyatlari", "Bleach", ["bleach"], "fiyat", "bleach manga fiyatları", ["bleach manga satın al", "bleach manga türkçe", "bleach manga kaç cilt"]),
    series("dragon-ball-manga", "Dragon Ball", ["dragon-ball"], "satin-al", "dragon ball manga satın al",
      ["dragon ball z manga satın al", "dragon ball manga kaç cilt", "dragon ball manga türkçe", "dragon ball z manga türkçe"]),
    series("solo-leveling-manga", "Solo Leveling", ["solo-leveling-webtoon", "solo-leveling-sert-kapak", "solo-leveling-varyant-kapak", "solo-leveling-varyant-kapak-kuse-baski"], "satin-al", "solo leveling manga türkçe",
      ["solo leveling manga satın al", "türkçe manga solo leveling", "solo leveling manga türkçe satın al"]),
    series("vinland-saga-manga", "Vinland Saga", ["vinland-saga-vinland-destani", "vinland-saga-vinland-destani-akil-celen"], "satin-al", "vinland saga manga türkçe",
      ["vinland saga manga türkçe satın al", "vinland saga manga satın al", "vinland destanı manga"]),
    series("blue-lock-manga", "Blue Lock", ["blue-lock", "blue-lock-episode-nagi"], "satin-al", "blue lock manga satın al", ["manga kitap blue lock", "blue lock manga türkçe", "blue lock manga"]),
    series("haikyu-manga-seti", "Haikyu!!", ["haikyu"], "set", "haikyu manga seti", ["haikyu manga satın al", "haikyu manga türkçe", "haikyu manga kaç cilt"]),
    series("my-hero-academia-manga", "My Hero Academia (Kahramanlık Akademim)", ["kahramanlik-akademim"], "satin-al", "my hero academia manga satın al",
      ["my hero academia manga satın al türkiye", "kahramanlık akademim manga seti", "kahramanlık akademik manga seti", "my hero academia manga türkçe"]),
    series("spy-x-family-manga", "Spy x Family", ["spy-x-family"], "satin-al", "spy x family manga satın al", ["spy x family manga türkçe", "spy x family manga"]),
    series("call-of-the-night-manga", "Call of the Night (Gecenin Çağrısı)", ["gecenin-cagrisi"], "satin-al", "call of the night manga satın al", ["call of the night manga türkçe", "gecenin çağrısı manga"]),
    series("a-silent-voice-manga", "A Silent Voice (Sessizliğin Sesi)", ["sessizligin-sesi"], "satin-al", "a silent voice manga türkçe satın al", ["a silent voice manga", "sessizliğin sesi manga"]),
    series("jojo-manga", "JoJo's Bizarre Adventure", ["jojo-s-bizarre-adventure-part-1-phantom-blood", "jojo-s-bizarre-adventure-part-2-battle-tendency"], "satin-al", "jojo türkçe manga satın al",
      ["jojo manga satın al", "jojo türkçe manga komik şeyler", "jojo türkçe manga ne zaman çıkacak", "jojo manga"]),
    series("your-name-manga", "Your Name (Senin Adın)", ["senin-adin"], "fiyat", "your name manga fiyatları", ["your name manga satın al", "senin adın manga"]),
    series("monster-manga", "Monster", ["monster"], "satin-al", "monster manga satın al", ["monster manga seti", "monster türkçe manga"]),
    series("fullmetal-alchemist-manga", "Fullmetal Alchemist (Çelik Simyacı)", ["fullmetal-alchemist-celik-simyaci"], "satin-al", "fullmetal alchemist manga satın al", ["fullmetal alchemist manga türkçe", "çelik simyacı manga"]),
    series("one-punch-man-manga", "One-Punch Man", ["one-punch-man-tek-yumruk"], "satin-al", "one punch man manga türkçe", ["one punch man manga satın al", "tek yumruk manga"]),
    series("frieren-manga", "Frieren", ["frieren"], "satin-al", "frieren manga satın al", ["frieren manga türkçe", "frieren manga"]),
    series("sakamoto-days-manga", "Sakamoto Days", ["sakamoto-days-sakamoto-gunleri"], "satin-al", "sakamoto days manga", ["sakamoto days manga kaç kitap", "sakamoto days manga türkçe", "sakamoto günleri manga"]),
    series("nana-manga", "Nana", ["nana"], "satin-al", "nana manga", ["nana manga kaç kitap", "nana manga türkçe", "nana manga satın al"]),
    series("dr-stone-manga", "Dr. Stone", ["dr-stone"], "satin-al", "dr stone manga türkçe satın al", ["dr stone manga", "dr stone manga türkçe"]),
    series("tokyo-revengers-manga", "Tokyo Revengers", ["tokyo-revengers"], "satin-al", "tokyo revengers manga", ["tokyo revengers manga türkçe", "tokyo revengers manga satın al"]),
    series("gachiakuta-manga", "Gachiakuta", ["gachiakuta"], "satin-al", "gachiakuta manga satın al", ["gachiakuta manga türkçe", "gachiakuta manga"]),
    series("oyasumi-punpun-manga", "Oyasumi Punpun (İyi Geceler Punpun)", ["iyi-geceler-punpun"], "satin-al", "oyasumi punpun manga satın al", ["punpun manga satın al", "iyi geceler punpun manga"]),
    series("dandadan-manga", "Dandadan", ["dandadan"], "satin-al", "dandadan manga", ["dandadan manga türkçe", "dandadan manga satın al"]),
    series("kaiju-no-8-manga", "Kaiju No. 8", ["kaiju-no-8-8-no-lu-canavar"], "satin-al", "kaiju no 8 manga", ["kaiju no 8 manga türkçe", "8 nolu canavar manga"]),
  ]),
];

export const KEYWORD_GROUPS: KwGroup[] = ["Fiyat ve satın alma", "Kitapçılar", "Manga önerileri", "Türlere göre", "Konulara göre", "Yayınevleri", "Rehberler", "Seriler"];

const BY_SLUG = new Map(SEO_KEYWORDS.map((k) => [k.slug, k]));
export const keywordBySlug = (slug: string): SeoKeyword | undefined => BY_SLUG.get(slug);

/** Sorguyu karşılaştırma için sadeleştirir (Türkçe karakter + noktalama bağımsız). */
export function normalizeQuery(s: string): string {
  return s
    .toLocaleLowerCase("tr-TR")
    .replace(/[ığüşöç]/g, (c) => ({ ı: "i", ğ: "g", ü: "u", ş: "s", ö: "o", ç: "c" })[c] ?? c)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const BY_QUERY = new Map<string, SeoKeyword>();
for (const k of SEO_KEYWORDS) for (const q of [k.keyword, ...k.also]) if (!BY_QUERY.has(normalizeQuery(q))) BY_QUERY.set(normalizeQuery(q), k);

/** Site içi aramada yazılan ifade bir anahtar kelimeyle birebir eşleşiyorsa o sayfayı döndürür. */
export const keywordForQuery = (q: string): SeoKeyword | undefined => BY_QUERY.get(normalizeQuery(q));

/** Aynı gruptaki diğer sayfalar (iç bağlantı). */
export const siblingKeywords = (k: SeoKeyword, limit = 8): SeoKeyword[] =>
  SEO_KEYWORDS.filter((x) => x.group === k.group && x.slug !== k.slug).slice(0, limit);
