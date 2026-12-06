/** Tür açılış sayfaları için kısa, özgün tanıtım metinleri (arama niyeti: "en iyi X mangaları", "X manga önerileri"). */
const COPY: Record<string, string> = {
  aksiyon: "Aksiyon mangaları; nefes kesen dövüş sahneleri, güçlü rakipler ve sürekli yükselen tansiyonla en çok okunan türdür. Shonen klasiklerinden modern seinen hikâyelerine kadar Türkçe yayımlanan tüm aksiyon mangalarını burada bulabilirsin.",
  macera: "Macera mangaları yeni dünyalara yolculuk, keşif ve dostluk üzerine kuruludur. Korsanlardan avcılara, fantastik krallıklardan bilinmeyen adalara uzanan Türkçe macera mangalarını cilt cilt en ucuz fiyatlarıyla karşılaştır.",
  komedi: "Komedi mangaları gündelik absürtlükten parodiye uzanan, hızlı okunan ve keyif veren seriler sunar. Kafa dağıtmak ya da mangaya yeni başlamak için ideal Türkçe komedi mangaları burada.",
  dram: "Dram mangaları karakterlerin iç dünyasına, ilişkilerine ve hayatın zor anlarına odaklanır. Duygusal derinliği olan, iz bırakan Türkçe dram mangalarını ve en ucuz fiyatlarını bu sayfada bulabilirsin.",
  fantastik: "Fantastik mangalar büyü, efsanevi yaratıklar ve hayal gücüyle örülmüş dünyalar sunar. Karanlık fantastikten epik maceralara kadar Türkçe yayımlanan tüm fantastik mangalar burada listelenir.",
  korku: "Korku mangaları gerilimi, tekinsiz atmosferi ve unutulmaz görselleriyle türün en etkileyici örneklerini barındırır. Junji Ito klasiklerinden modern korku serilerine Türkçe korku mangalarını keşfet.",
  gizem: "Gizem mangaları çözülmeyi bekleyen sırlar, dedektiflik ve akıl oyunlarıyla okuru sayfaya bağlar. Türkçe yayımlanan gizem ve dedektif mangalarının tüm ciltlerini en ucuz fiyatlarıyla karşılaştır.",
  psikolojik: "Psikolojik mangalar karakterlerin zihnine, ahlaki ikilemlere ve akıl oyunlarına odaklanan derin hikâyeler anlatır. Düşündüren, tartışılan Türkçe psikolojik mangalar bu sayfada.",
  romantik: "Romantik mangalar aşk, ilişkiler ve büyüme hikâyeleriyle geniş bir okur kitlesine hitap eder. Okul romantizminden yetişkin ilişkilerine Türkçe romantik mangaların en ucuz fiyatlarını bul.",
  "bilim-kurgu": "Bilim kurgu mangaları gelecek, teknoloji, uzay ve distopik dünyalarla insanlığı sorgular. Mecha'dan siberpunka Türkçe yayımlanan bilim kurgu mangalarını cilt cilt karşılaştır.",
  "gunluk-yasam": "Günlük yaşam (slice of life) mangaları sıradan anların sıcaklığını anlatan, huzur veren serilerdir. Rahatlatıcı, samimi Türkçe günlük yaşam mangaları burada.",
  spor: "Spor mangaları takım ruhu, rekabet ve azimle heyecanı zirvede tutar. Voleyboldan basketbola Türkçe yayımlanan spor mangalarının tüm ciltlerini en ucuza tamamla.",
  dogaustu: "Doğaüstü mangalar ruhlar, lanetler, iblisler ve görünmeyen güçlerle dolu dünyalar anlatır. Türkçe doğaüstü mangaları ve en ucuz fiyatlarını bu sayfada keşfet.",
  gerilim: "Gerilim mangaları sürükleyici kurgusu ve sürprizleriyle bir cildi bitirince diğerini aldırır. Türkçe gerilim (thriller) mangalarını en ucuz fiyatlarıyla karşılaştır.",
  shonen: "Shonen mangalar genç okurlara yönelik, aksiyon, dostluk ve azim temalı serilerdir; dünyanın en çok satan mangaları bu kategoridedir. Türkçe shonen mangaların tüm ciltleri burada.",
  seinen: "Seinen mangalar yetişkin okurlara yönelik, daha karanlık ve olgun temaları işleyen serilerdir. Türkçe yayımlanan seinen mangaları ve en ucuz fiyatlarını keşfet.",
  shoujo: "Shoujo mangalar duygusal derinlik, ilişkiler ve karakter gelişimine odaklanan serilerdir. Türkçe shoujo mangaların tüm ciltlerini en ucuz fiyatlarıyla bul.",
  isekai: "Isekai mangalarında kahraman başka bir dünyaya ışınlanır ya da yeniden doğar. Türkçe yayımlanan isekai mangaları ve en ucuz fiyatları burada.",
};

export function genreIntro(slug: string, name: string, count: number): string {
  return (
    COPY[slug] ??
    `${name} türündeki mangalar bu sayfada listelenir. Türkçe yayımlanan ${name.toLocaleLowerCase("tr")} mangalarının tüm ciltlerini, yayınevlerini ve en ucuz fiyatlarını karşılaştır.`
  ) + ` Şu anda ${count} Türkçe ${name.toLocaleLowerCase("tr")} manga serisi takip ediliyor.`;
}
