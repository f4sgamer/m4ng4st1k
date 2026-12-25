/**
 * Mağaza başlığı yanlış çözüldüğü için ayrı seri açılmış ciltler ("Noragami 5 Başıboş Tanrı" gibi).
 * Her satır canlı katalogdaki ISBN sırası ve kapakla doğrulandı (Aralık 2026). Özel baskılar (bez ciltli, şömizli,
 * varyant kapak) ve başka yayınevinin baskıları bilerek ayrı bırakıldı.
 * Veritabanına bir kez uygulanır (merge-series.ts); eski adresler next.config.ts içinde yenilerine yönlenir.
 */
export const MERGE_KEY = "2026-12-tekrar-seriler";

export type SeriesMerge = {
  /** Kalacak seri */
  to: string;
  title?: string;
  /** Mağazaların bu seri için kullandığı diğer adlar */
  aliases?: string[];
  /** cilt adresi → hedef serideki cilt no (0: tek cilt) */
  volumes?: Record<string, number>;
  /** Bütün ciltleri aynı numarayla taşınacak seriler */
  all?: string[];
  /** Kalan cildin kapağı yanlışsa taşınanınki kullanılır. */
  takeCover?: boolean;
  /** Eski adres yeniden kullanılabilir; yönlendirme yazılmaz. */
  noRedirect?: boolean;
};

export const SERIES_MERGES: SeriesMerge[] = [
  { to: "noragami", aliases: ["Başıboş Tanrı Noragami"], volumes: {
    "noragami-5-basibos-tanri-tek-cilt": 5, "basibos-tanri-noragami-9-adacitoka-tek-cilt": 9,
    "noragami-10-adacitoka-tek-cilt": 10, "noragami-11-adacitoka-tek-cilt": 11,
  } },
  { to: "bungou-stray-dogs", volumes: {
    "bungou-stray-dogs-1-edebiyatin-sokak-kopekleri-tek-cilt": 1, "bungou-stray-dogs-3-edebiyatin-sokak-kopekleri-tek-cilt": 3,
    "bungou-stray-dogs-6-edebiyatin-sokak-kopekleri-tek-cilt": 6,
  } },
  { to: "cadi-avcisi-witch-hunter", takeCover: true, aliases: ["Witch Hunter – Cadı Avcısı"], volumes: {
    "cadi-avcisi-witch-hunter-cho-jung-man-tek-cilt": 1, "witch-hunter-cadi-avcisi-cilt-3": 3,
  } },
  { to: "carpisma", volumes: { "carpisma-3-ipek-burak-oky-tek-cilt": 3 } },
  { to: "fairy-tail", volumes: { "fairy-tail-1-hiro-masima-tek-cilt": 1, "fairy-tail-8-hiro-masima-tek-cilt": 8 } },
  { to: "genclik-yolculugu", volumes: { "genclik-yolculugu-4-io-sakisaka-tek-cilt": 4 } },
  { to: "kara-kahya", volumes: { "kara-kahya-5-yana-toboso-tek-cilt": 5 } },
  { to: "kuroko-nun-basketbolu", volumes: {
    "kuroko-nun-basketbolu-1-tadatosi-fujimaki-tek-cilt": 1, "kurokonun-basketbolu-7-tadatosi-fujimaki-tek-cilt": 7,
    "kurokonun-basketbolu-8-tadatosi-fujimaki-tek-cilt": 8,
  } },
  { to: "one-piece", volumes: { "one-piece-27-uvertur-tek-cilt": 27 } },
  { to: "suikast-sinifi", volumes: { "suikast-sinifi-17-yusei-matsui-tek-cilt": 17 } },
  { to: "tokyo-revengers", aliases: ["Tokyo İntikamcıları"], volumes: {
    "tokyo-revengers-3-tokyo-intikamcilari-tek-cilt": 3, "tokyo-revengers-4-tokyo-intikamcilari-ken-vakui-tek-cilt": 4,
  } },
  { to: "yedi-olumcul-gunah", volumes: { "yedi-olumcul-gunah-15-nakaba-suzuki-tek-cilt": 15 } },
  { to: "tokyo-gul", volumes: { "tokyo-cilt-9": 9 } },
  { to: "yildiz-bekcisi-kopek", volumes: { "yildiz-bekcisi-kopek-takasi-murakami-tek-cilt": 0 } },
  { to: "derslerini-verelim", aliases: ["Derslerini Verelim Get Schooled"], volumes: { "derslerini-verelim-get-schooled-cilt-5": 5 } },
  { to: "weapon-x", volumes: { "weapon-x-3-modern-savas-greg-pak-tek-cilt": 3 } },
  { to: "uncanny-inhumans", volumes: { "uncanny-inhumans-4-charles-soule-tek-cilt": 4 } },
  { to: "infinity-countdown", volumes: { "infinity-countdown-gerry-duggan-tek-cilt": 0 } },
  { to: "barbar-conanin-vahsi-kilici", volumes: { "barbar-conanin-vahsi-kilici-13-michael-fleisher-tek-cilt": 13 } },
  { to: "en-kahraman-ridvan", volumes: { "en-kahraman-ridvan-10-seytan-ridvan-a-karsi-tek-cilt": 10 } },
  { to: "berlin", volumes: { "berlin-tas-sehir-birinci-tek-cilt": 1, "berlin-isik-sehir-ucuncu-tek-cilt": 3 } },
  { to: "gyo", volumes: { "gyo-junji-ito-tek-cilt": 0 } },
  { to: "frankenstein-junji-ito-basyapit-seckisi", aliases: ["Frankenstein"], volumes: { "frankenstein-tek-cilt": 0 } },
  { to: "urperti-junji-ito-basyapit-seckisi", aliases: ["Ürperti"], volumes: { "urperti-tek-cilt": 0 } },
  { to: "junji-ito-nun-kedi-gunlugu-yon-muu", aliases: ["Junji İto'nun Kedi Günlüğü"], volumes: { "junji-itonun-kedi-gunlugu-tek-cilt": 0 } },
  { to: "disney-manga-prenses-ve-kurbaga", aliases: ["Disney Manga Prenses Kurbağa"], volumes: { "disney-manga-prenses-kurbaga-tek-cilt": 0 } },
  { to: "ragnarok-valkurleri-tuhaf-oyku", volumes: { "ragnarok-valkurleri-tuhaf-oyku-lu-bu-fengxian-ucan-general-tek-cilt": 1 } },

  // Aynı seri iki (üç) adla satılıyor
  { to: "buyucu-kiz-madoka-magica", aliases: ["Büyücü Kız"], all: ["buyucu-kiz"] },
  { to: "buyucu-kiz-madoka-magica-bir-isyan-oykusu", aliases: ["Bir İsyan Öyküsü"], all: ["bir-isyan-oykusu"] },
  { to: "yalniz-kurt-ve-yavrusu", aliases: ["Yalnız Kurt", "Lone Wolf and Cub"], all: ["yalniz-kurt", "lone-wolf-and-cub"] },
  { to: "rosario-vampire-sezon-2-tilsimli-kolye-ve-vampir", aliases: ["Rosario and Vampire Sezon 2"], all: ["rosario-and-vampire-sezon-2"] },
  { to: "seraph-of-the-end-kiyamet-melegi", volumes: { "seraph-of-the-end-kiyamet-melegi-29-seraph-of-the-end-kiyamet-melegi-tek-cilt": 29, "seraph-of-the-end-kiyamet-melegi-tek-cilt": 33 } },
  { to: "vinland-saga-vinland-destani", volumes: { "vinland-saga-vinland-destani-tek-cilt": 10 }, all: ["vinland-saga-vinland-destani-akil-celen"] },
  { to: "senbazuru-bin-turna-felsefesi", aliases: ["Senbazuru"], all: ["senbazuru"] },

  // Numarasız "Tek cilt" kaydı aslında serinin bir cildi (kapaktaki numara)
  { to: "ilahi-bahcenin-avcisi", volumes: { "ilahi-bahcenin-avcisi-tek-cilt": 1 } },
  { to: "kotu-kedi-serafettin", volumes: { "kotu-kedi-serafettin-tek-cilt": 5 } },
  { to: "medalist-madalya-pesinde", volumes: { "medalist-madalya-pesinde-tek-cilt": 1 } },
  { to: "moriwaki-nin-deprem-rehberi", volumes: { "moriwaki-nin-deprem-rehberi-tek-cilt": 1 } },
  { to: "sahirin-gelini", volumes: { "sahirin-gelini-tek-cilt": 1 } },
  { to: "seninle-bir-iklim", volumes: { "seninle-bir-iklim-tek-cilt": 1 } },
  { to: "slime-olarak-reenkarne-oldugum-zaman", volumes: { "slime-olarak-reenkarne-oldugum-zaman-tek-cilt": 3 } },
  { to: "yeni-normal", volumes: { "yeni-normal-tek-cilt": 1 } },
  { to: "yamada-kun-ile-ask-hikayem-seviye-999", volumes: { "yamada-kun-ile-ask-hikayem-seviye-999-cilt-999": 2 } },
  // "Dövüş Sınıfı 3" serinin adı; 3. cilt sanılan kayıt da 1. cilt. Gerçek 3. cilt çıkınca adresi yeniden kullanılacak.
  { to: "dovus-sinifi", all: ["dovus-sinifi-3"] },
  { to: "dovus-sinifi", volumes: { "dovus-sinifi-cilt-3": 1 }, noRedirect: true },

  // Assassin's Creed ile iki ciltlik "Komplolar" serisi birbirine karışmıştı
  { to: "assassin-s-creed-1-desmond", volumes: { "assassin-s-creed-cilt-2": 2 }, noRedirect: true },
  { to: "assassin-s-creed", title: "Assassin's Creed", volumes: {
    "assassin-s-creed-1-desmond-tek-cilt": 1, "assassin-s-creed-2-aquilus-tek-cilt": 2,
    "assassin-s-creed-3-accipiter-tek-cilt": 3, "assassin-s-creed-5-el-cakr-tek-cilt": 5,
  } },
  { to: "otisabi-3-dokunakli-temaslar-yilmaz-aslanturk", volumes: {
    "otisabi-3-dokunakli-temaslar-yilmaz-aslanturk-tek-cilt": 3, "otisabi-kayitdisi-hatiralar-4-yilmaz-aslanturk-tek-cilt": 4,
  } },
];

/** Birleştirmeden sonra adı/adresi düzeltilen seriler (eski adres → yeni) */
export const SERIES_RENAMES: { from: string; slug: string; title: string }[] = [
  { from: "assassin-s-creed-1-desmond", slug: "assassin-s-creed-komplolar", title: "Assassin's Creed: Komplolar" },
  { from: "otisabi-3-dokunakli-temaslar-yilmaz-aslanturk", slug: "otisabi", title: "Otisabi" },
];

export const volumeSlug = (series: string, n: number) => (n ? `${series}-cilt-${n}` : `${series}-tek-cilt`);
const seriesOf = (volume: string) => volume.replace(/-(?:tek-cilt|cilt-\d+)$/, "");

/** Kaldırılan sayfaların eski adresleri; arama motoru ve paylaşılmış bağlantılar boşa düşmesin. */
export function mergeRedirects() {
  const renamed = new Map(SERIES_RENAMES.map((r) => [r.from, r.slug]));
  const out = new Map<string, string>();
  for (const m of SERIES_MERGES) {
    if (m.noRedirect) continue;
    const to = renamed.get(m.to) ?? m.to;
    for (const [old, n] of Object.entries(m.volumes ?? {})) {
      out.set(`/manga/${old}`, `/manga/${volumeSlug(to, n)}`);
      if (seriesOf(old) !== m.to) out.set(`/seri/${seriesOf(old)}`, `/seri/${to}`);
    }
    for (const s of m.all ?? []) {
      out.set(`/seri/${s}`, `/seri/${to}`);
      out.set(`/manga/${s}-cilt-:n(\\d+)`, `/manga/${to}-cilt-:n`);
    }
  }
  for (const r of SERIES_RENAMES) {
    if (!out.has(`/seri/${r.from}`)) out.set(`/seri/${r.from}`, `/seri/${r.slug}`);
    out.set(`/manga/${r.from}-cilt-:n(\\d+)`, `/manga/${r.slug}-cilt-:n`);
  }
  return [...out].map(([source, destination]) => ({ source, destination, permanent: true }));
}
