import Link from "next/link";
import { adminSponsoredSlots, adminStores } from "@/db/admin";
import { AdminForm } from "@/components/AdminForm";
import { AdminDrawer } from "@/components/AdminShell";
import { AdminTabs, pickTab } from "@/components/AdminTabs";
import { StoreLogo } from "@/components/StoreLogo";
import { addSponsored, deleteSponsored, saveStore } from "../islemler";
import { requireAdmin } from "@/lib/auth";

const PLACE: Record<string, string> = { all: "Ana sayfa ve cilt", home: "Ana sayfa", volume: "Cilt" };

export default async function Page({ searchParams }: { searchParams: Promise<{ sekme?: string }> }) {
  await requireAdmin();
  const tab = pickTab((await searchParams).sekme, ["ayarlar", "sponsorlu"] as const);
  const [stores, slots] = await Promise.all([adminStores(), adminSponsoredSlots()]);
  const today = new Date().toISOString().slice(0, 10);
  const nextMonth = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
  return (
    <div className="space-y-4">
      <AdminTabs base="/yonetim/magazalar" active={tab} tabs={[{ key: "ayarlar", label: "Mağaza ayarları" }, { key: "sponsorlu", label: "Sponsorlu alanlar", count: slots.length }]} />

      {tab === "ayarlar" ? (
        <>
          <p className="max-w-4xl text-muted">
            Kapalı mağaza taranmaz, fiyatları sitede görünmez. Ortaklık şablonu <code className="font-mono text-xs">{"https://partner/?u={url}"}</code> veya{" "}
            <code className="font-mono text-xs">?utm_source=mangastik</code> biçiminde olur. Amazon, Trendyol ve Hepsiburada kodları{" "}
            <Link href="/yonetim/ortaklik" className="book-a">Ortaklık sayfasında</Link>.
          </p>
          <div className="yp-rows">
            <div className="yp-store yp-store-h" aria-hidden>
              <span>Mağaza</span><span>Açık</span><span>Kargo (TL)</span><span>Bedava kargo</span><span>Aralık (sn)</span><span>Ortaklık şablonu</span><span />
            </div>
            {stores.map((s) => (
              <AdminForm key={s.id} action={saveStore} submit="Kaydet" quiet values={{ id: s.id }} className="yp-store">
                <span className="yp-wide flex min-w-0 items-center gap-2 font-semibold">
                  <StoreLogo slug={s.slug} name={s.name} size="sm" />
                  <a href={s.homepage} target="_blank" rel="noopener noreferrer" className="truncate hover:underline">{s.name}</a>
                </span>
                <label className="flex min-h-9 items-center gap-2">
                  <input type="checkbox" name="acik" value="1" defaultChecked={s.active} className="size-[17px] accent-accent2" aria-label={`${s.name} açık`} />
                  <span className="adm-lab !mb-0">Açık</span>
                </label>
                <label><span className="adm-lab">Kargo (TL)</span><input name="kargo" inputMode="decimal" aria-label="Kargo (TL)" className="adm-in w-full" defaultValue={s.fee === null ? "" : s.fee / 100} placeholder="?" /></label>
                <label><span className="adm-lab">Bedava kargo (TL)</span><input name="bedava" inputMode="decimal" aria-label="Bedava kargo sınırı (TL)" className="adm-in w-full" defaultValue={s.free === null ? "" : s.free / 100} placeholder="yok" /></label>
                <label><span className="adm-lab">Aralık (sn)</span><input name="aralik" inputMode="decimal" aria-label="İstek aralığı (saniye)" className="adm-in w-full" defaultValue={s.interval / 1000} /></label>
                <label className="yp-wide"><span className="adm-lab">Ortaklık şablonu</span><input name="sablon" aria-label="Ortaklık şablonu" className="adm-in w-full font-mono md:text-xs" maxLength={500} defaultValue={s.tpl ?? ""} placeholder="yok" /></label>
              </AdminForm>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="yp-bar justify-between">
            <p className="text-muted">Sponsorlu mağazalar ana sayfada ve cilt teklif listesinde “Sponsorlu” etiketiyle görünür.</p>
            <AdminDrawer label="Sponsorlu alan ekle" title="Sponsorlu alan ekle" primary>
              <AdminForm action={addSponsored} submit="Ekle" reset className="yp-fields">
                <label>
                  <span className="adm-lab">Mağaza</span>
                  <select name="magaza" className="adm-in w-full">{stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
                </label>
                <label>
                  <span className="adm-lab">Yerleşim</span>
                  <select name="alan" defaultValue="all" className="adm-in w-full">{Object.entries(PLACE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                </label>
                <label><span className="adm-lab">Başlangıç</span><input name="basla" type="date" defaultValue={today} className="adm-in w-full" /></label>
                <label><span className="adm-lab">Bitiş</span><input name="bitis" type="date" defaultValue={nextMonth} className="adm-in w-full" /></label>
              </AdminForm>
            </AdminDrawer>
          </div>
          <div className="yp-table">
            <table className="adm">
              <thead><tr><th>Mağaza</th><th>Yerleşim</th><th>Başlangıç</th><th>Bitiş</th><th /></tr></thead>
              <tbody>
                {slots.map((sp) => (
                  <tr key={sp.id}>
                    <td className="font-semibold">{sp.store}</td>
                    <td>{PLACE[sp.placement] ?? sp.placement}</td>
                    <td>{sp.starts}</td>
                    <td>{sp.ends} {sp.ends < today && <span className="mag-badge mag-badge-muted">Bitti</span>}</td>
                    <td className="num"><AdminForm action={deleteSponsored} submit="Kaldır" variant="danger" confirm={`${sp.store} sponsorlu alanı kaldırılsın mı?`} values={{ id: sp.id }} /></td>
                  </tr>
                ))}
                {!slots.length && <tr><td colSpan={5} className="text-muted">Tanımlı sponsorlu alan yok.</td></tr>}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
