import Link from "next/link";
import { AdminForm } from "@/components/AdminForm";
import { StoreLogo } from "@/components/StoreLogo";
import { adminAffiliatePartners, adminAmazonDirectLinks, adminStores } from "@/db/admin";
import { buildAdsTxt, getAdSettings } from "@/lib/ads";
import { buildAmazonProductUrl, buildPartnerTargetUrl, hasConfiguredAffiliate } from "@/lib/affiliate";
import { requireAdmin } from "@/lib/auth";
import { volumeName } from "@/lib/text";
import { clearAmazonAsin, importAmazonLinks, saveAdSettings, saveAffiliatePartner } from "../islemler";

const PARTNER_GUIDES: Record<
  string,
  { signupUrl: string; signupLabel: string; tip: string; placeholder: string }
> = {
  "amazon-tr": {
    signupUrl: "https://gelirortakligi.amazon.com.tr/",
    signupLabel: "Amazon Türkiye Gelir Ortaklığı",
    tip: "Takip Kodun (ör. mangastik-21) tanımlı olduğunda tüm cilt ve seri sayfalarındaki Amazon bağlantıları otomatik olarak komisyonlu çalışır. Doğrulanmış ASIN girilen ciltler doğrudan /dp/ASIN ürün sayfasına, diğerleri sıfır kırık link garantisiyle Amazon kitap aramasına gider. Amazon kuralları gereği 'Doğrudan link' açık kalmalı.",
    placeholder: "İsteğe bağlı özel şablon (genelde boş bırakılır, sadece Takip Kodu yeterlidir)",
  },
  trendyol: {
    signupUrl: "https://www.trendyol.com/s/trendyol-affiliate-programi",
    signupLabel: "Trendyol Affiliate / Influencer",
    tip: "Affiliate ağı (Admitad, Gelir Ortakları, ReklamAction vb.) kullanıyorsan deeplink şablonunu https://.../?ulp={url} biçiminde yapıştır. Influencer koleksiyon linkin varsa https://ty.gl/... adresini doğrudan girebilirsin.",
    placeholder: "https://ad.admitad.com/g/.../?ulp={url} veya https://ty.gl/...",
  },
  hepsiburada: {
    signupUrl: "https://influencer.hepsiburada.com/",
    signupLabel: "Hepsiburada LinkGelir / Affiliate",
    tip: "Affiliate ağı deeplink şablonu (https://.../?ulp={url}), sorgu parametresi (?utm_source=...) veya Hepsiburada LinkGelir koleksiyon linki (https://app.hb.biz/...) girebilirsin.",
    placeholder: "https://.../?ulp={url} veya https://app.hb.biz/...",
  },
};

export default async function AffiliateAdminPage() {
  await requireAdmin();
  const [partners, stores, ads, amazonLinks] = await Promise.all([
    adminAffiliatePartners(),
    adminStores(),
    getAdSettings(),
    adminAmazonDirectLinks(60),
  ]);
  const adsTxtPreview = buildAdsTxt(ads);
  const amazonPartner = partners.find((p) => p.slug === "amazon-tr") ?? null;

  const partnerClicks7 = partners.reduce((a, p) => a + p.clicks7, 0);
  const partnerClicks30 = partners.reduce((a, p) => a + p.clicks30, 0);
  const storeClicks30 = stores.reduce((a, s) => a + s.clicks, 0);
  const activeCoded =
    partners.filter((p) => p.active && hasConfiguredAffiliate(p)).length +
    stores.filter((s) => s.active && Boolean(s.tpl?.trim())).length;
  const totalChannels = partners.filter((p) => p.active).length + stores.filter((s) => s.active).length;

  return (
    <div className="space-y-8">
      <div className="mag-panel p-5">
        <h2 className="mag-section-h2">Satış Ortaklığı (Affiliate) Merkezi</h2>
        <p className="mt-1.5 max-w-3xl text-sm text-muted">
          Amazon.com.tr, Trendyol ve Hepsiburada ortaklık kodlarını buradan tanımladığın anda tüm cilt ve seri sayfalarındaki
          bağlantılar otomatik olarak senin gelir ortaklığı kodunla çalışır; kod değişikliği veya yeniden yayınlama gerekmez.
        </p>

        <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-line pt-4 sm:grid-cols-4">
          <div>
            <dt className="text-xs font-bold text-muted">Pazaryeri tıklama (7 gün)</dt>
            <dd className="mt-0.5 font-display text-2xl text-ink">{partnerClicks7}</dd>
          </div>
          <div>
            <dt className="text-xs font-bold text-muted">Pazaryeri tıklama (30 gün)</dt>
            <dd className="mt-0.5 font-display text-2xl text-ink">{partnerClicks30}</dd>
          </div>
          <div>
            <dt className="text-xs font-bold text-muted">Kitapçı tıklama (30 gün)</dt>
            <dd className="mt-0.5 font-display text-2xl text-ink">{storeClicks30}</dd>
          </div>
          <div>
            <dt className="text-xs font-bold text-muted">Kod tanımlı kanal</dt>
            <dd className="mt-0.5 font-display text-2xl text-ink">
              {activeCoded} / {totalChannels}
            </dd>
          </div>
        </dl>
      </div>

      {/* Pazaryerleri */}
      <section className="space-y-4">
        <h3 className="mag-section-h2">Pazaryeri Ortaklıkları</h3>
        <ul className="space-y-4">
          {partners.map((p) => {
            const configured = hasConfiguredAffiliate(p);
            const sampleUrl = buildPartnerTargetUrl(p, "Berserk 1 manga");
            const sampleDirectUrl =
              p.slug === "amazon-tr" ? buildAmazonProductUrl(p, "6257586496") : null;
            const guide = PARTNER_GUIDES[p.slug];
            return (
              <li key={p.id} className="mag-panel p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <StoreLogo slug={p.slug} name={p.name} size="lg" />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-base font-extrabold">{p.name}</h4>
                        <span
                          className={`mag-badge ${
                            !p.active
                              ? "mag-badge-muted"
                              : configured
                                ? "mag-badge-ok"
                                : "mag-badge-yl"
                          }`}
                        >
                          {!p.active ? "Gizli" : configured ? "Gelir Kodu Aktif" : "Kod Bekleniyor"}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-muted">
                        7 gün: <b className="text-ink">{p.clicks7}</b> · 30 gün: <b className="text-ink">{p.clicks30}</b> · Toplam: <b className="text-ink">{p.clicksTotal}</b> tıklama
                      </p>
                    </div>
                  </div>
                  {guide && (
                    <a
                      href={guide.signupUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="glass-btn px-3 py-1.5 text-xs"
                    >
                      {guide.signupLabel} ↗
                    </a>
                  )}
                </div>

                {guide && <p className="mt-3 text-xs leading-relaxed text-muted">{guide.tip}</p>}

                <AdminForm
                  action={saveAffiliatePartner}
                  submit="Kaydet"
                  values={{ id: p.id }}
                  className="mt-4 flex flex-wrap items-end gap-4"
                >
                  <label className="flex min-h-10 items-center gap-2 text-sm font-semibold">
                    <input type="checkbox" name="acik" value="1" defaultChecked={p.active} className="size-4 accent-accent2" />
                    Sitede göster
                  </label>

                  {p.tagParam && (
                    <label className="w-full sm:w-48">
                      <span className="adm-lab">Takip Kodu ({p.tagParam}=)</span>
                      <input
                        name="kod"
                        className="adm-in w-full font-mono"
                        maxLength={80}
                        defaultValue={p.trackingTag ?? ""}
                        placeholder="mangastik-21"
                      />
                    </label>
                  )}

                  <label className="w-full sm:min-w-64 sm:flex-1">
                    <span className="adm-lab">Ortaklık Şablonu veya Sabit Link</span>
                    <input
                      name="sablon"
                      className="adm-in w-full font-mono md:text-xs"
                      maxLength={500}
                      defaultValue={p.affiliateTemplate ?? ""}
                      placeholder={guide?.placeholder ?? "https://.../?u={url} veya ?utm_source=mangastik"}
                    />
                  </label>

                  <label className="w-full sm:w-52">
                    <span className="adm-lab">Kart Açıklaması</span>
                    <input
                      name="etiket"
                      className="adm-in w-full"
                      maxLength={80}
                      defaultValue={p.badge ?? ""}
                      placeholder="Güncel fiyatı gör"
                    />
                  </label>

                  <label className="flex min-h-10 items-center gap-2 text-xs font-semibold text-muted" title="Amazon Associates için açık olmalıdır.">
                    <input type="checkbox" name="dogrudan" value="1" defaultChecked={p.directLink} className="size-4 accent-accent2" />
                    Doğrudan link (maskesiz)
                  </label>
                </AdminForm>

                {sampleUrl && (
                  <div className="mt-3 space-y-1 rounded-2xl border border-line bg-bg/50 px-3 py-2 text-xs">
                    <div>
                      <span className="font-bold text-muted">Örnek arama linki (“Berserk 1. Cilt”): </span>
                      <a
                        href={sampleUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="break-all font-mono text-accent2 underline"
                      >
                        {sampleUrl}
                      </a>
                    </div>
                    {sampleDirectUrl && (
                      <div>
                        <span className="font-bold text-muted">Örnek doğrudan ürün linki (ASIN: 6257586496): </span>
                        <a
                          href={sampleDirectUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="break-all font-mono text-accent2 underline"
                        >
                          {sampleDirectUrl}
                        </a>
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {/* Amazon Doğrudan Ürün Linki / ASIN Toplu Ekleme */}
      <section className="mag-panel space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="mag-section-h2">Amazon.com.tr Doğrudan Ürün Linkleri (Toplu Ekleme)</h3>
              <span className="mag-badge mag-badge-ok">
                {amazonLinks.totalLinked} / {amazonLinks.totalVolumes} cilt bağlı
              </span>
            </div>
            <p className="mt-1.5 max-w-3xl text-xs leading-relaxed text-muted">
              Amazon SiteStripe’tan aldığın <code className="font-mono">https://amzn.to/...</code> kısa linklerini,{" "}
              <code className="font-mono">amazon.com.tr/.../dp/...</code> ürün adreslerini veya 10 haneli ASIN kodlarını satır satır yapıştır.
              Kitap ASIN’i ISBN-10 ise (ör. <code className="font-mono">6257586496</code> → <code className="font-mono">9786257586498</code>)
              katalogdaki manga cildi <b>otomatik eşleşir</b>. <code className="font-mono">B0...</code> kodlu ürünlerde satır başına cilt slug’ı
              veya ISBN-13 yazabilirsin (ör. <code className="font-mono">berserk-cilt-1 https://amzn.to/...</code>).
            </p>
          </div>
        </div>

        <AdminForm
          action={importAmazonLinks}
          submit="Eşleştir ve Kaydet"
          className="space-y-3"
        >
          <label className="block">
            <span className="adm-lab">Amazon linkleri veya ASIN listesi (her satıra 1 kayıt, tek seferde en fazla 100)</span>
            <textarea
              name="linkler"
              rows={5}
              className="adm-in mt-1 w-full font-mono text-xs"
              placeholder={
                "https://amzn.to/3Xttbls\nhttps://www.amazon.com.tr/dp/625758650X\nberserk-cilt-1 https://amzn.to/..."
              }
            />
          </label>
        </AdminForm>

        {amazonLinks.items.length > 0 && (
          <div className="overflow-x-auto border-t border-line pt-4">
            <table className="adm">
              <thead>
                <tr>
                  <th>Cilt</th>
                  <th>ISBN-13</th>
                  <th>Amazon ASIN</th>
                  <th>Canlı Ortaklık Linki</th>
                  <th>İşlem</th>
                </tr>
              </thead>
              <tbody>
                {amazonLinks.items.map((row) => {
                  const href = amazonPartner
                    ? buildAmazonProductUrl(amazonPartner, row.amazonAsin)
                    : `https://www.amazon.com.tr/dp/${row.amazonAsin}`;
                  return (
                    <tr key={row.id}>
                      <td className="font-bold">
                        <Link href={`/manga/${row.slug}`} className="underline decoration-dotted hover:text-accent2">
                          {volumeName(row.seriesTitle, row.number, row.label)}
                        </Link>
                      </td>
                      <td className="font-mono text-xs text-muted">{row.isbn ?? "—"}</td>
                      <td className="font-mono text-xs font-bold">{row.amazonAsin}</td>
                      <td className="max-w-xs truncate font-mono text-xs">
                        {href ? (
                          <a href={href} target="_blank" rel="noopener noreferrer" className="text-accent2 underline">
                            {href}
                          </a>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td>
                        <AdminForm action={clearAmazonAsin} submit="Kaldır" values={{ id: row.id }} plain />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Mevcut Kitapçı Mağazaları Özeti */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="mag-section-h2">Takip Edilen Kitapçıların Ortaklık Durumu</h3>
          <Link href="/yonetim/magazalar" className="book-a text-sm">
            Şablonları düzenle →
          </Link>
        </div>
        <div className="mag-panel overflow-x-auto p-4">
          <table className="adm">
            <thead>
              <tr>
                <th>Mağaza</th>
                <th>Durum</th>
                <th>Ortaklık Şablonu</th>
                <th>30 gün tıklama</th>
              </tr>
            </thead>
            <tbody>
              {stores.map((st) => (
                <tr key={st.id}>
                  <td className="font-bold">
                    <span className="inline-flex items-center gap-2">
                      <StoreLogo slug={st.slug} name={st.name} size="sm" />
                      <span>{st.name}</span>
                    </span>
                  </td>
                  <td>
                    {!st.active ? (
                      <span className="mag-badge mag-badge-muted">Kapalı</span>
                    ) : st.tpl ? (
                      <span className="mag-badge mag-badge-ok">Kod aktif</span>
                    ) : (
                      <span className="mag-badge mag-badge-yl">Doğrudan link</span>
                    )}
                  </td>
                  <td className="max-w-xs truncate font-mono text-xs text-muted">{st.tpl ?? "—"}</td>
                  <td className="font-bold">{st.clicks}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Google AdSense & Rahatsız Etmeyen Reklam Alanları */}
      <section className="mag-panel space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="mag-section-h2">Google AdSense &amp; Rahatsız Etmeyen Reklamlar</h3>
              <span
                className={`mag-badge ${
                  ads.enabled && ads.adsenseClient
                    ? "mag-badge-ok"
                    : "mag-badge-yl"
                }`}
              >
                {ads.enabled && ads.adsenseClient ? "Reklamlar Aktif" : ads.adsenseClient ? "Doğrulama Hazır (Reklam Kapalı)" : "Kurulum Bekleniyor"}
              </span>
            </div>
            <p className="mt-1.5 max-w-3xl text-xs text-muted">
              Pop-up, tam ekran geçiş veya yapışkan alt bar kullanılmaz. Yalnızca içerik aralarına oturan yatay banner alanları açılır;
              yayıncı kimliğini girdiğin anda <code className="font-mono">/ads.txt</code> ve site doğrulama etiketi otomatik yayınlanır.
            </p>
          </div>
          <a
            href="https://adsense.google.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="glass-btn px-3 py-1.5 text-xs"
          >
            Google AdSense ↗
          </a>
        </div>

        <AdminForm action={saveAdSettings} submit="Reklam ayarlarını kaydet" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="flex min-h-10 items-center gap-2 text-sm font-semibold sm:col-span-2 lg:col-span-3">
            <input type="checkbox" name="etkin" value="1" defaultChecked={ads.enabled} className="size-4 accent-accent2" />
            <span>Reklam birimlerini ve AdSense scriptini sitede etkinleştir</span>
          </label>

          <label>
            <span className="adm-lab">Yayıncı Kimliği (ca-pub-...)</span>
            <input
              name="istemci"
              className="adm-in w-full font-mono md:text-xs"
              maxLength={40}
              defaultValue={ads.adsenseClient ?? ""}
              placeholder="ca-pub-1234567890123456"
            />
          </label>

          <label>
            <span className="adm-lab">Ana Sayfa Slot ID (Bölümler arası)</span>
            <input
              name="slot_home"
              className="adm-in w-full font-mono md:text-xs"
              maxLength={30}
              defaultValue={ads.slotHome ?? ""}
              placeholder="İsteğe bağlı (ör. 1234567890)"
            />
          </label>

          <label>
            <span className="adm-lab">Haberler Slot ID (/haberler &amp; detay)</span>
            <input
              name="slot_news"
              className="adm-in w-full font-mono md:text-xs"
              maxLength={30}
              defaultValue={ads.slotNews ?? ""}
              placeholder="İsteğe bağlı (ör. 2345678901)"
            />
          </label>

          <label>
            <span className="adm-lab">Katalog Slot ID (/kesfet &amp; /manga alt)</span>
            <input
              name="slot_catalog"
              className="adm-in w-full font-mono md:text-xs"
              maxLength={30}
              defaultValue={ads.slotCatalog ?? ""}
              placeholder="İsteğe bağlı (ör. 3456789012)"
            />
          </label>

          <label className="sm:col-span-2">
            <span className="adm-lab">Ek ads.txt satırları (isteğe bağlı)</span>
            <input
              name="ads_txt"
              className="adm-in w-full font-mono md:text-xs"
              maxLength={1000}
              defaultValue={ads.adsTxtExtra ?? ""}
              placeholder="AdSense satırı otomatik üretilir; ekstra ağ varsa buraya ekle"
            />
          </label>
        </AdminForm>

        {adsTxtPreview && (
          <div className="rounded-2xl border border-line bg-bg/50 px-3 py-2 text-xs">
            <span className="font-bold text-muted">Otomatik </span>
            <a href="/ads.txt" target="_blank" rel="noopener noreferrer" className="font-mono text-accent2 underline">
              /ads.txt
            </a>
            <span className="font-bold text-muted"> çıktısı: </span>
            <code className="break-all font-mono">{adsTxtPreview.trim()}</code>
          </div>
        )}
      </section>
    </div>
  );
}
