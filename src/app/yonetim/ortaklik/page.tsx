import Link from "next/link";
import { AdminForm } from "@/components/AdminForm";
import { StoreLogo } from "@/components/StoreLogo";
import { adminAffiliatePartners, adminStores } from "@/db/admin";
import { buildAdsTxt, getAdSettings } from "@/lib/ads";
import { buildPartnerTargetUrl, hasConfiguredAffiliate } from "@/lib/affiliate";
import { requireAdmin } from "@/lib/auth";
import { saveAdSettings, saveAffiliatePartner } from "../islemler";

const PARTNER_GUIDES: Record<
  string,
  { signupUrl: string; signupLabel: string; tip: string; placeholder: string }
> = {
  "amazon-tr": {
    signupUrl: "https://gelirortakligi.amazon.com.tr/",
    signupLabel: "Amazon Türkiye Gelir Ortaklığı",
    tip: "Onay aldıktan sonra paneldeki Mağaza Kimliği / Takip Kimliğini (ör. mangastik-21) yukarıdaki Takip Kodu alanına yaz. Amazon kuralları gereği 'Doğrudan link' açık kalmalı.",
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
  const [partners, stores, ads] = await Promise.all([
    adminAffiliatePartners(),
    adminStores(),
    getAdSettings(),
  ]);
  const adsTxtPreview = buildAdsTxt(ads);

  const partnerClicks7 = partners.reduce((a, p) => a + p.clicks7, 0);
  const partnerClicks30 = partners.reduce((a, p) => a + p.clicks30, 0);
  const storeClicks30 = stores.reduce((a, s) => a + s.clicks, 0);
  const activeCoded =
    partners.filter((p) => p.active && hasConfiguredAffiliate(p)).length +
    stores.filter((s) => s.active && Boolean(s.tpl?.trim())).length;
  const totalChannels = partners.filter((p) => p.active).length + stores.filter((s) => s.active).length;

  return (
    <div className="space-y-8">
      <div className="glass p-5">
        <h2 className="font-display text-lg font-bold">Satış Ortaklığı (Affiliate) Merkezi</h2>
        <p className="mt-1 max-w-3xl text-sm text-muted">
          Amazon.com.tr, Trendyol ve Hepsiburada ortaklık kodlarını buradan tanımladığın anda tüm cilt ve seri sayfalarındaki
          bağlantılar otomatik olarak senin gelir ortaklığı kodunla çalışır; kod değişikliği veya yeniden yayınlama gerekmez.
        </p>

        <dl className="mt-5 flex flex-wrap gap-x-10 gap-y-4 border-t border-line pt-4">
          <div>
            <dt className="text-xs text-muted">Pazaryeri tıklama (7 gün)</dt>
            <dd className="text-2xl font-bold">{partnerClicks7}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Pazaryeri tıklama (30 gün)</dt>
            <dd className="text-2xl font-bold">{partnerClicks30}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Kitapçı tıklama (30 gün)</dt>
            <dd className="text-2xl font-bold">{storeClicks30}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Kod tanımlı kanal</dt>
            <dd className="text-2xl font-bold">
              {activeCoded} / {totalChannels}
            </dd>
          </div>
        </dl>
      </div>

      {/* Pazaryerleri */}
      <section className="space-y-4">
        <h3 className="font-display text-lg font-bold">Pazaryeri Ortaklıkları</h3>
        <ul className="space-y-4">
          {partners.map((p) => {
            const configured = hasConfiguredAffiliate(p);
            const sampleUrl = buildPartnerTargetUrl(p, "Berserk 1 manga");
            const guide = PARTNER_GUIDES[p.slug];
            return (
              <li key={p.id} className="glass p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <StoreLogo slug={p.slug} name={p.name} size="lg" />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-base font-bold">{p.name}</h4>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            configured && p.active
                              ? "bg-emerald-600/15 text-emerald-800 dark:text-emerald-300"
                              : "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                          }`}
                        >
                          {!p.active ? "Gizli" : configured ? "Gelir Kodu Aktif" : "Kod Bekleniyor"}
                        </span>
                      </div>
                      <p className="text-xs text-muted">
                        7 gün: <b>{p.clicks7}</b> · 30 gün: <b>{p.clicks30}</b> · Toplam: <b>{p.clicksTotal}</b> tıklama
                      </p>
                    </div>
                  </div>
                  {guide && (
                    <a
                      href={guide.signupUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="glass-btn rounded-full px-3 py-1 text-xs"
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
                  <label className="flex items-center gap-2 pb-2 text-sm">
                    <input type="checkbox" name="acik" value="1" defaultChecked={p.active} className="size-4" />
                    Sitede göster
                  </label>

                  {p.tagParam && (
                    <label>
                      <span className="adm-lab">Takip Kodu ({p.tagParam}=)</span>
                      <input
                        name="kod"
                        className="adm-in w-48 font-mono"
                        maxLength={80}
                        defaultValue={p.trackingTag ?? ""}
                        placeholder="mangastik-21"
                      />
                    </label>
                  )}

                  <label className="min-w-64 flex-1">
                    <span className="adm-lab">Ortaklık Şablonu veya Sabit Link</span>
                    <input
                      name="sablon"
                      className="adm-in w-full font-mono text-xs"
                      maxLength={500}
                      defaultValue={p.affiliateTemplate ?? ""}
                      placeholder={guide?.placeholder ?? "https://.../?u={url} veya ?utm_source=mangastik"}
                    />
                  </label>

                  <label>
                    <span className="adm-lab">Kart Açıklaması</span>
                    <input
                      name="etiket"
                      className="adm-in w-52"
                      maxLength={80}
                      defaultValue={p.badge ?? ""}
                      placeholder="Güncel fiyatı gör"
                    />
                  </label>

                  <label className="flex items-center gap-2 pb-2 text-xs text-muted" title="Amazon Associates için açık olmalıdır.">
                    <input type="checkbox" name="dogrudan" value="1" defaultChecked={p.directLink} className="size-4" />
                    Doğrudan link (maskesiz)
                  </label>
                </AdminForm>

                {sampleUrl && (
                  <div className="mt-3 rounded-lg border border-line bg-bg/50 px-3 py-2 text-xs">
                    <span className="font-semibold text-muted">Örnek hedef (“Berserk 1. Cilt”): </span>
                    <a
                      href={sampleUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="break-all font-mono text-accent2 underline"
                    >
                      {sampleUrl}
                    </a>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {/* Mevcut Kitapçı Mağazaları Özeti */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-display text-lg font-bold">Takip Edilen Kitapçıların Ortaklık Durumu</h3>
          <Link href="/yonetim/magazalar" className="text-sm font-semibold text-accent2 underline">
            Şablonları düzenle →
          </Link>
        </div>
        <div className="overflow-x-auto">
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
                  <td className="font-semibold">{st.name}</td>
                  <td>
                    {!st.active ? (
                      <span className="text-muted">Kapalı</span>
                    ) : st.tpl ? (
                      <span className="font-semibold text-drop">Kod aktif</span>
                    ) : (
                      <span className="text-muted">Doğrudan link</span>
                    )}
                  </td>
                  <td className="max-w-xs truncate font-mono text-xs text-muted">{st.tpl ?? "—"}</td>
                  <td>{st.clicks}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Google AdSense & Rahatsız Etmeyen Reklam Alanları */}
      <section className="glass space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-lg font-bold">Google AdSense &amp; Rahatsız Etmeyen Reklamlar</h3>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  ads.enabled && ads.adsenseClient
                    ? "bg-emerald-600/15 text-emerald-800 dark:text-emerald-300"
                    : "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                }`}
              >
                {ads.enabled && ads.adsenseClient ? "Reklamlar Aktif" : ads.adsenseClient ? "Doğrulama Hazır (Reklam Kapalı)" : "Kurulum Bekleniyor"}
              </span>
            </div>
            <p className="mt-1 max-w-3xl text-xs text-muted">
              Pop-up, tam ekran geçiş veya yapışkan alt bar kullanılmaz. Yalnızca içerik aralarına oturan yatay banner alanları açılır;
              yayıncı kimliğini girdiğin anda <code className="font-mono">/ads.txt</code> ve site doğrulama etiketi otomatik yayınlanır.
            </p>
          </div>
          <a
            href="https://adsense.google.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="glass-btn rounded-full px-3 py-1 text-xs"
          >
            Google AdSense ↗
          </a>
        </div>

        <AdminForm action={saveAdSettings} submit="Reklam ayarlarını kaydet" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="flex items-center gap-2 text-sm sm:col-span-2 lg:col-span-3">
            <input type="checkbox" name="etkin" value="1" defaultChecked={ads.enabled} className="size-4" />
            <span>Reklam birimlerini ve AdSense scriptini sitede etkinleştir</span>
          </label>

          <label>
            <span className="adm-lab">Yayıncı Kimliği (ca-pub-...)</span>
            <input
              name="istemci"
              className="adm-in w-full font-mono text-xs"
              maxLength={40}
              defaultValue={ads.adsenseClient ?? ""}
              placeholder="ca-pub-1234567890123456"
            />
          </label>

          <label>
            <span className="adm-lab">Ana Sayfa Slot ID (Bölümler arası)</span>
            <input
              name="slot_home"
              className="adm-in w-full font-mono text-xs"
              maxLength={30}
              defaultValue={ads.slotHome ?? ""}
              placeholder="İsteğe bağlı (ör. 1234567890)"
            />
          </label>

          <label>
            <span className="adm-lab">Haberler Slot ID (/haberler &amp; detay)</span>
            <input
              name="slot_news"
              className="adm-in w-full font-mono text-xs"
              maxLength={30}
              defaultValue={ads.slotNews ?? ""}
              placeholder="İsteğe bağlı (ör. 2345678901)"
            />
          </label>

          <label>
            <span className="adm-lab">Katalog Slot ID (/kesfet &amp; /manga alt)</span>
            <input
              name="slot_catalog"
              className="adm-in w-full font-mono text-xs"
              maxLength={30}
              defaultValue={ads.slotCatalog ?? ""}
              placeholder="İsteğe bağlı (ör. 3456789012)"
            />
          </label>

          <label className="sm:col-span-2">
            <span className="adm-lab">Ek ads.txt satırları (isteğe bağlı)</span>
            <input
              name="ads_txt"
              className="adm-in w-full font-mono text-xs"
              maxLength={1000}
              defaultValue={ads.adsTxtExtra ?? ""}
              placeholder="AdSense satırı otomatik üretilir; ekstra ağ varsa buraya ekle"
            />
          </label>
        </AdminForm>

        {adsTxtPreview && (
          <div className="rounded-lg border border-line bg-bg/50 px-3 py-2 text-xs">
            <span className="font-semibold text-muted">Otomatik </span>
            <a href="/ads.txt" target="_blank" rel="noopener noreferrer" className="font-mono text-accent2 underline">
              /ads.txt
            </a>
            <span className="font-semibold text-muted"> çıktısı: </span>
            <code className="font-mono">{adsTxtPreview.trim()}</code>
          </div>
        )}
      </section>
    </div>
  );
}
