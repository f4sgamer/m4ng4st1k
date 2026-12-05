import Link from "next/link";
import { adminSponsoredSlots, adminStores } from "@/db/admin";
import { AdminForm } from "@/components/AdminForm";
import { StoreLogo } from "@/components/StoreLogo";
import { addSponsored, deleteSponsored, saveStore } from "../islemler";
import { requireAdmin } from "@/lib/auth";

export default async function Page() {
  await requireAdmin();
  const [stores, slots] = await Promise.all([adminStores(), adminSponsoredSlots()]);
  const today = new Date().toISOString().slice(0, 10);
  const nextMonth = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
  return (
    <div className="space-y-8">
      <p className="mag-panel border-l-4 border-l-accent2 p-4 text-sm text-muted">
        Kapatılan mağaza taranmaz ve fiyatları sitede görünmez. Ortaklık şablonunda <code className="font-mono">{"https://partner/?u={url}"}</code> veya <code className="font-mono">?utm_source=mangastik</code> biçimleri kullanılabilir. Amazon.com.tr, Trendyol ve Hepsiburada ortaklık kodları için{" "}
        <Link href="/yonetim/ortaklik" className="book-a">Ortaklık sekmesine</Link> geç.
      </p>

      <ul className="space-y-4">
        {stores.map((s) => (
          <li key={s.id} className="mag-panel p-5">
            <div className="mb-3 flex flex-wrap items-center gap-2.5">
              <StoreLogo slug={s.slug} name={s.name} size="md" />
              <h2 className="text-base font-extrabold">{s.name}</h2>
              <span className={`mag-badge ${s.active ? "mag-badge-ok" : "mag-badge-muted"}`}>{s.active ? "Açık" : "Kapalı"}</span>
              <a href={s.homepage} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-muted underline underline-offset-2">
                {new URL(s.homepage).host} ↗
              </a>
            </div>
            <AdminForm action={saveStore} submit="Kaydet" values={{ id: s.id }} className="flex flex-wrap items-end gap-4">
              <label className="flex min-h-10 items-center gap-2 text-sm font-semibold">
                <input type="checkbox" name="acik" value="1" defaultChecked={s.active} className="size-4 accent-accent2" />
                Açık
              </label>
              <label className="w-28">
                <span className="adm-lab">Kargo (TL)</span>
                <input name="kargo" className="adm-in w-full" defaultValue={s.fee === null ? "" : s.fee / 100} placeholder="bilinmiyor" />
              </label>
              <label className="w-36">
                <span className="adm-lab">Bedava kargo (TL)</span>
                <input name="bedava" className="adm-in w-full" defaultValue={s.free === null ? "" : s.free / 100} />
              </label>
              <label className="w-24">
                <span className="adm-lab">Aralık (sn)</span>
                <input name="aralik" className="adm-in w-full" defaultValue={s.interval / 1000} />
              </label>
              <label className="w-full sm:min-w-64 sm:flex-1">
                <span className="adm-lab">Ortaklık bağlantısı şablonu</span>
                <input name="sablon" className="adm-in w-full font-mono md:text-xs" maxLength={500} defaultValue={s.tpl ?? ""} placeholder="https://…?u={url} veya ?utm_source=mangastik" />
              </label>
            </AdminForm>
          </li>
        ))}
      </ul>

      <section className="mag-panel space-y-4 p-5">
        <div>
          <h2 className="mag-section-h2">Sponsorlu Mağaza Alanları</h2>
          <p className="mt-1 text-sm text-muted">Aktif sponsorlu mağazalar ana sayfada ve cilt teklif listesinde açıkça “Sponsorlu” etiketiyle gösterilir.</p>
        </div>
        <AdminForm action={addSponsored} submit="Sponsorlu ekle" className="flex flex-wrap items-end gap-4">
          <label className="w-full sm:w-auto">
            <span className="adm-lab">Mağaza</span>
            <select name="magaza" className="adm-in w-full sm:w-auto">{stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
          </label>
          <label className="w-full sm:w-auto">
            <span className="adm-lab">Yerleşim</span>
            <select name="alan" defaultValue="all" className="adm-in w-full sm:w-auto">
              <option value="all">Ana sayfa + Cilt</option>
              <option value="home">Yalnızca Ana sayfa</option>
              <option value="volume">Yalnızca Cilt</option>
            </select>
          </label>
          <label className="w-full sm:w-auto">
            <span className="adm-lab">Başlangıç</span>
            <input name="basla" type="date" defaultValue={today} className="adm-in w-full sm:w-auto" />
          </label>
          <label className="w-full sm:w-auto">
            <span className="adm-lab">Bitiş</span>
            <input name="bitis" type="date" defaultValue={nextMonth} className="adm-in w-full sm:w-auto" />
          </label>
        </AdminForm>
        {slots.length > 0 ? (
          <ul className="divide-y-2 divide-line border-t-2 border-line pt-2">
            {slots.map((sp) => (
              <li key={sp.id} className="flex flex-wrap items-center justify-between gap-4 py-3 text-sm">
                <span><b className="font-extrabold">{sp.store}</b> · <span className="mag-badge mag-badge-yl">{sp.placement}</span> · {sp.starts} – {sp.ends}</span>
                <AdminForm action={deleteSponsored} submit="Kaldır" values={{ id: sp.id }} />
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-muted">Tanımlı sponsorlu alan yok.</p>}
      </section>
    </div>
  );
}
