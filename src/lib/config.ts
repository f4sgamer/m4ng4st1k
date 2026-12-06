export const DEMO = process.env.NEXT_PUBLIC_DEMO !== "0";
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://mangastik.com";
/** İkinci el pazaryeri şimdilik arka planda tutulur; açmak için NEXT_PUBLIC_SHOW_SECONDHAND=1 yapılır. */
export const SHOW_SECONDHAND = process.env.NEXT_PUBLIC_SHOW_SECONDHAND === "1";
/** Haber dış yönlendirme gelir/takip parametreleri (örn. "utm_source=mangastik&utm_medium=referral"). */
export const NEWS_PARTNER_QUERY = process.env.NEWS_PARTNER_QUERY ?? "utm_source=mangastik&utm_medium=referral&utm_campaign=haberler";

/** IndexNow anahtarı (Bing, Yandex, Seznam, Naver anında dizinleme). Gizli değildir; /indexnow.txt adresinde yayımlanır. */
export const INDEXNOW_KEY = process.env.INDEXNOW_KEY ?? "1ca0538edafcd3c65b21935282f858d9";
