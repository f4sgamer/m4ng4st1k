import Link from "next/link";
import { listSecondhand, secondhandStats } from "@/db/queries";
import { AdminForm } from "@/components/AdminForm";
import { PlatformBadge } from "@/components/PlatformBadge";
import { requireAdmin } from "@/lib/auth";
import { formatPrice } from "@/lib/text";
import { addSecondhandManual, deleteSecondhand, importSecondhandJson } from "../islemler";

export default async function AdminSecondhandPage() {
  await requireAdmin();
  const [{ items }, stats] = await Promise.all([
    listSecondhand({ limit: 50 }),
    secondhandStats(),
  ]);

  return (
    <div className="space-y-8">
      <section className="glass p-5">
        <h2 className="font-display text-lg font-semibold">İkinci El Durumu</h2>
        <p className="mt-1 text-sm text-muted">
          Eşleşen: <b className="text-ink">{stats.matched}</b> · Listelenmemiş: <b className="text-ink">{stats.unlisted}</b>
          {stats.byPlatform.length > 0 && ` · ${stats.byPlatform.map((p) => `${p.platform}: ${p.count}`).join(", ")}`}
        </p>
        <p className="mt-2 text-xs text-muted">
          Not: Sahibinden, Letgo, Dolap ve Gardrops sitelerinde anti-bot / robots.txt kısıtları bulunduğunda otomatik tarayıcı zorlamadan durur.
          Yetkili veri beslemelerini veya JSON dışa aktarımlarını aşağıdan doğrudan sınıflandırıcıdan geçirerek ekleyebilirsin
          (&ldquo;özel ilan&rdquo; ve &ldquo;bu ilanı satın almayın&rdquo; kayıtları otomatik elenir).
        </p>
      </section>

      <section className="glass p-5">
        <h2 className="mb-3 font-display text-lg font-semibold">Tek İlan Ekle</h2>
        <AdminForm action={addSecondhandManual} submit="Sınıflandır & Ekle">
          <div className="grid w-full gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label>
              <span className="adm-lab">Platform</span>
              <select name="platform" className="adm-in w-full">
                <option value="sahibinden">Sahibinden</option>
                <option value="letgo">Letgo</option>
                <option value="dolap">Dolap</option>
                <option value="gardrops">Gardrops</option>
                <option value="diger">Diğer</option>
              </select>
            </label>
            <label>
              <span className="adm-lab">Başlık</span>
              <input name="baslik" required maxLength={220} placeholder="Berserk 1-5. Cilt Manga Seti" className="adm-in w-full" />
            </label>
            <label>
              <span className="adm-lab">İlan URL</span>
              <input name="url" type="url" required placeholder="https://www.sahibinden.com/ilan/..." className="adm-in w-full" />
            </label>
            <label>
              <span className="adm-lab">Fiyat (TL)</span>
              <input name="fiyat" placeholder="450" className="adm-in w-full" />
            </label>
            <label>
              <span className="adm-lab">Şehir</span>
              <input name="sehir" placeholder="İstanbul" className="adm-in w-full" />
            </label>
            <label>
              <span className="adm-lab">Durum</span>
              <input name="durum" placeholder="Az kullanılmış" className="adm-in w-full" />
            </label>
            <label className="sm:col-span-2 lg:col-span-3">
              <span className="adm-lab">Açıklama (başlıkta seri yoksa buradan okunur)</span>
              <textarea name="aciklama" rows={2} className="adm-in w-full" placeholder="Temiz okunmuş manga ciltleri..." />
            </label>
          </div>
        </AdminForm>
      </section>

      <section className="glass p-5">
        <h2 className="mb-3 font-display text-lg font-semibold">Toplu JSON Aktarımı</h2>
        <AdminForm action={importSecondhandJson} submit="Toplu İçe Aktar">
          <label className="w-full">
            <span className="adm-lab">JSON dizisi (platform, url, title, description, price [TL veya kuruş], city, condition)</span>
            <textarea
              name="json"
              rows={5}
              className="adm-in w-full font-mono text-xs"
              placeholder='[{"platform":"dolap","url":"https://dolap.com/...","title":"Chainsaw Man 1. cilt","price":120,"city":"Ankara"}]'
            />
          </label>
        </AdminForm>
      </section>

      <section className="overflow-x-auto">
        <table className="adm">
          <thead>
            <tr>
              <th>Platform</th>
              <th>İlan</th>
              <th>Eşleşme</th>
              <th>Fiyat</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {items.map((it) => (
              <tr key={it.id}>
                <td><PlatformBadge platform={it.platform} /></td>
                <td>
                  <Link href={`/ikinci-el/${it.slug}`} className="font-medium underline">{it.title}</Link>
                  {it.city && <span className="ml-2 text-xs text-muted">{it.city}</span>}
                </td>
                <td className="text-xs">
                  {it.unlisted ? (
                    <span className="text-muted">Listelenmemiş</span>
                  ) : (
                    <span>{it.seriesTitle ?? "—"} ({it.matchSource === "description" ? "açıklama" : "başlık"})</span>
                  )}
                </td>
                <td className="font-mono">{it.price !== null ? formatPrice(it.price) : "—"}</td>
                <td>
                  <AdminForm action={deleteSecondhand} submit="Sil" plain values={{ id: it.id }} />
                </td>
              </tr>
            ))}
            {!items.length && (
              <tr>
                <td colSpan={5} className="py-6 text-center text-muted">Henüz ikinci el kayıt yok.</td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
