/** Bilgi amaçlı aramalara ("manga nedir", "manga nasıl okunur" ...) cevap veren rehber metinleri. */
export type GuideSection = { title: string; paragraphs: string[] };
export type GuideFaq = { q: string; a: string };

export const GUIDES: Record<"nedir" | "nasil-okunur" | "manhwa" | "yas", { sections: GuideSection[]; faq: GuideFaq[] }> = {
  nedir: {
    sections: [
      {
        title: "Manga ne demek?",
        paragraphs: [
          "Manga (漫画), Japonca'da \"çizgi roman\" ya da \"serbest çizim\" anlamına gelir. Bugün dünyada Japonya'da üretilen çizgi romanların genel adı olarak kullanılır. Japonya'da her yaştan ve her ilgi alanından okura yönelik manga yayımlanır; ekonomi anlatan mangalardan aşk hikâyelerine, spor dramalarından korku öykülerine kadar.",
          "Mangalar genellikle önce haftalık ya da aylık dergilerde bölüm bölüm yayımlanır, ardından bu bölümler tankōbon denen ciltlerde toplanır. Türkiye'de kitapçılarda gördüğün manga kitapları bu ciltlerin Türkçe çevirileridir; bir cilt çoğunlukla 180–220 sayfa ve 8–10 bölüm içerir.",
        ],
      },
      {
        title: "Mangayı diğer çizgi romanlardan ayıran ne?",
        paragraphs: [
          "Okuma yönü: Japonca sağdan sola okunduğu için mangalar da sağdan sola okunur; kitabın \"son\" sayfası bizim için ilk sayfadır. Türkçe baskıların çoğu bu orijinal yönü korur.",
          "Siyah beyaz baskı: Haftalık yayın temposu nedeniyle mangaların büyük kısmı siyah beyazdır; yalnızca bazı açılış sayfaları renklidir. Bu da ciltleri renkli çizgi romanlara göre daha uygun fiyatlı yapar.",
          "Uzun ve tek elden hikâyeler: Batı çizgi romanlarında karakterler onlarca yıl farklı yazarlarla sürerken, bir manga genellikle tek bir yazar-çizerin (mangaka) baştan sona anlattığı, sonu olan bir hikâyedir.",
        ],
      },
      {
        title: "Manga türleri: shonen, seinen, shoujo, josei",
        paragraphs: [
          "Mangalar hedef okur kitlesine göre sınıflandırılır. Shonen genç erkek okura yönelik aksiyon ve macera ağırlıklı seriler (One Piece, Naruto, Jujutsu Kaisen); shoujo genç kız okura yönelik romantik ve duygusal hikâyeler (Nana, Fruits Basket); seinen yetişkin erkek okura yönelik daha karanlık ve olgun seriler (Berserk, Vinland Saga, Monster); josei ise yetişkin kadın okura yönelik gerçekçi ilişki hikâyeleridir.",
          "Bu etiketler bir yaş sınırı değil, derginin hedef kitlesidir; her türden okur her türü okuyabilir. Konu bakımından da aksiyon, romantik, korku, spor, isekai, günlük yaşam gibi alt türler vardır.",
        ],
      },
      {
        title: "Türkçe mangaya nereden başlanır?",
        paragraphs: [
          "Türkiye'de Gerekli Şeyler, Komikşeyler, Marmara Çizgi, Akılçelen, Athica, Kayıp Kıta gibi yayınevleri yüzlerce seriyi Türkçe yayımlıyor. Yeni başlayanlar için popüler, çok uzun olmayan ve bitmiş bir seriyle başlamak en iyisidir. Aynı cilt kitapçılar arasında farklı fiyatlarla satıldığından almadan önce fiyat karşılaştırmak ciddi tasarruf sağlar.",
        ],
      },
    ],
    faq: [
      { q: "Manga kitap mıdır?", a: "Evet. Manga, ciltler hâlinde basılan çizgi roman kitaplarıdır; kitapçılarda genellikle çizgi roman rafında satılır ve ISBN numarası taşır." },
      { q: "Manga ile anime arasındaki fark nedir?", a: "Manga basılı çizgi romandır, anime ise Japon animasyonudur. Popüler animelerin çoğu bir mangadan uyarlanır; animesi biten bir hikâyeye çoğu zaman mangadan devam edilebilir." },
      { q: "Bir manga kaç cilttir?", a: "Seriden seriye değişir: tek ciltlik hikâyeler de var, 100 cildi aşan seriler de. Türkiye'de en çok okunan seriler genellikle 10 ile 30 cilt arasındadır." },
    ],
  },
  "nasil-okunur": {
    sections: [
      {
        title: "Sağdan sola: kitabı ters taraftan aç",
        paragraphs: [
          "Mangalar Japonca'nın yazım yönüne uygun olarak sağdan sola okunur. Türkçe kitaplarda arka kapak sandığın taraf aslında mangada ön kapaktır. Kitabı açtığında ilk okuyacağın sayfa sağ taraftaki sayfadır; sayfaları soldan sağa doğru çevirirsin.",
          "Çoğu Türkçe baskının son sayfasında (bizim için ilk sayfa) \"Dur! Burası son sayfa\" türünden bir uyarı ve okuma yönünü gösteren küçük bir şema bulunur.",
        ],
      },
      {
        title: "Panel ve konuşma balonu sırası",
        paragraphs: [
          "Sayfa içinde de kural aynıdır: sağ üstteki panelden başlarsın, aynı sıradaki panelleri sağdan sola okursun, sonra bir alt sıraya inersin. Konuşma balonları da aynı mantıkla sağdan sola ve yukarıdan aşağıya okunur.",
          "İlk birkaç sayfada zorlanman normal; genellikle bir cildin yarısına geldiğinde göz bu yöne alışır.",
        ],
      },
      {
        title: "Ses efektleri ve çeviri notları",
        paragraphs: [
          "Mangalarda çizimin parçası olan Japonca ses efektleri (ドン, ゴゴゴ gibi) çoğu zaman yerinde bırakılır ve yanlarına küçük Türkçe karşılıklar eklenir. Kültüre özgü kelimeler için sayfa kenarında ya da cildin sonunda çeviri notları bulunabilir.",
        ],
      },
    ],
    faq: [
      { q: "Türkçe mangalar da sağdan sola mı okunur?", a: "Türkiye'de yayımlanan mangaların neredeyse tamamı orijinal sağdan sola yönü korur. Bazı eski baskılar ve renkli webtoon uyarlamaları soldan sağa basılabilir." },
      { q: "Manga okumak zor mu?", a: "Hayır. Okuma yönüne birkaç sayfada alışılır. Yeni başlıyorsan kısa ve bitmiş bir seriyle başlamanı öneririz." },
    ],
  },
  manhwa: {
    sections: [
      {
        title: "Köken: Japonya ve Kore",
        paragraphs: [
          "Manga Japon çizgi romanıdır, manhwa ise Kore çizgi romanı. Çin çizgi romanlarına da manhua denir. Üçü de benzer bir çizim geleneğinden beslense de yayın biçimleri ve okuma alışkanlıkları farklıdır.",
        ],
      },
      {
        title: "Okuma yönü ve renk",
        paragraphs: [
          "Manga sağdan sola okunur ve çoğunlukla siyah beyazdır. Manhwa soldan sağa okunur; günümüzde çoğu manhwa dijital olarak, telefonda yukarıdan aşağı kaydırılan dikey şerit (webtoon) biçiminde ve tamamen renkli yayımlanır.",
          "Bu yüzden manhwaların basılı baskıları genellikle renkli ve kuşe kâğıttır; cilt başı fiyatları da mangalara göre daha yüksek olabilir.",
        ],
      },
      {
        title: "Türkçe basılan manhwalar",
        paragraphs: [
          "Türkiye'de Solo Leveling gibi popüler manhwalar da basılı olarak yayımlanıyor. Mangastik'te mangalarla birlikte bu basılı manhwaların fiyatlarını da karşılaştırabilirsin.",
        ],
      },
    ],
    faq: [
      { q: "Solo Leveling manga mı manhwa mı?", a: "Solo Leveling bir Kore webtoonu, yani manhwadır. Türkçe basılı baskısı da mevcuttur." },
      { q: "Manhwa sağdan sola mı okunur?", a: "Hayır, manhwa soldan sağa okunur; dijital webtoonlar ise yukarıdan aşağı kaydırılarak okunur." },
    ],
  },
  yas: {
    sections: [
      {
        title: "Manga bir yaş grubu değil, bir anlatım biçimi",
        paragraphs: [
          "\"Manga\" denince akla çocuk çizgi filmleri gelse de mangalar her yaştan okura göre yazılır. Japonya'da okul öncesine yönelik mangalar da var, yalnızca yetişkinlere yönelik ağır temalı seriler de. Bu yüzden \"manga kaç yaş için uygun\" sorusunun cevabı seriye göre değişir.",
        ],
      },
      {
        title: "Hedef kitleye göre etiketler",
        paragraphs: [
          "Shonen (genç erkek okur) ve shoujo (genç kız okur) etiketli seriler genellikle 10–12 yaş ve üzeri için yazılır; macera, arkadaşlık, spor ve romantizm ağırlıklıdır. Seinen ve josei ise yetişkin okura yöneliktir ve şiddet, psikolojik gerilim ya da olgun temalar içerebilir.",
          "Türkçe baskıların bir kısmının arka kapağında yaş önerisi bulunur. Bulunmuyorsa seri sayfasındaki tür bilgisine ve konu özetine bakmak iyi bir başlangıçtır.",
        ],
      },
      {
        title: "Manga kitapları zararlı mı?",
        paragraphs: [
          "Hayır; manga, yaşa uygun seçildiği sürece diğer kitaplar gibi okuma alışkanlığı kazandırır. Görsel anlatım sayesinde kitap okumaya isteksiz çocukları okumaya özendirebilir. Dikkat edilmesi gereken, içerik türüdür: korku, yoğun şiddet ya da yetişkin temalar içeren seriler küçük yaştaki okurlara uygun değildir.",
          "Ebeveyn olarak bir seriyi seçmeden önce ilk cildi birlikte karıştırmak, tür etiketlerine bakmak ve çocuğun ilgi alanına (spor, komedi, macera) uygun seriler seçmek en sağlıklı yöntemdir.",
        ],
      },
    ],
    faq: [
      { q: "12 yaşındaki bir çocuk hangi mangayı okuyabilir?", a: "Spor, komedi ve macera türündeki shonen seriler (ör. Haikyu!!, Spy x Family) bu yaş için genellikle uygundur. Korku, psikolojik ve seinen etiketli serilerden kaçınmak gerekir." },
      { q: "Death Note çocuklar için uygun mu?", a: "Death Note ölüm ve ahlak üzerine kurulu psikolojik bir gerilimdir; genellikle 15 yaş ve üzeri için önerilir." },
    ],
  },
};
