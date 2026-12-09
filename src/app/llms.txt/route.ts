import { DEMO, SITE_URL } from "@/lib/config";
import { LANDING_PAGES } from "@/lib/landing";

/** llms.txt (llmstxt.org): yapay zekâ arama asistanlarına sitenin ne olduğunu ve önemli sayfalarını anlatır. */
export function GET() {
  if (DEMO) return new Response("Not found", { status: 404 });
  const u = (p: string) => `${SITE_URL}${p}`;
  const body = `# Mangastik

> Türkiye'deki kitapçılarda satılan Türkçe manga ciltlerinin fiyatlarını karşılaştıran site. Her cildin en ucuz fiyatı, stok durumu, kargo dahil toplam, fiyat geçmişi, çıkış takvimi ve anime devam rehberi.

Fiyatlar mağazalardan düzenli olarak güncellenir ve Türk lirası (TRY) cinsindendir. Seri sayfaları (/seri/...) bir serinin Türkiye'de çıkan bütün ciltlerini, cilt sayfaları (/manga/...) tek bir cildin mağaza mağaza fiyatlarını gösterir.

## Fiyat ve satın alma
${LANDING_PAGES.map((x) => `- [${x.label}](${u(x.path)}): ${x.blurb}`).join("\n")}

## Katalog
- [Tüm Türkçe manga serileri](${u("/manga")}): A–Z seri listesi ve başlangıç fiyatları
- [Türler](${u("/tur")}): shonen, seinen, shoujo, korku, romantik ve diğer türler
- [Yayınevleri](${u("/yayinevi")}): Türkiye'de manga basan yayınevleri
- [Çıkış takvimi](${u("/takvim")}): yeni çıkan ve çıkacak Türkçe mangalar
- [Keşfet](${u("/kesfet")}): seri önerileri

## Rehber ve haber
- [Manga rehberi](${u("/manga-rehberi")}): manga okumaya başlama ve anime sonrası devam rehberi
- [Manga haberleri](${u("/haberler")}): Türkçe manga duyuruları
- [Anime fuarları](${u("/anime-fuarlari")}): Türkiye'deki anime ve manga fuarları

## Optional
- [Site haritası](${u("/sitemap.xml")})
`;
  return new Response(body, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=86400" } });
}
