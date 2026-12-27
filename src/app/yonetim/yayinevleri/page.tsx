import Link from "next/link";
import { adminPublishers } from "@/db/admin";
import { AdminForm } from "@/components/AdminForm";
import { AdminRowFilter } from "@/components/AdminShell";
import { addPublisher, setPublisher } from "../islemler";
import { requireAdmin } from "@/lib/auth";

export default async function Page() {
  await requireAdmin();
  const list = await adminPublishers();
  return (
    <div className="max-w-5xl space-y-4">
      <div className="yp-bar justify-between">
        <div className="yp-bar">
          <AdminRowFilter target="yayinevleri" placeholder="Yayınevi süz" />
          <span className="text-muted">{list.filter((p) => p.allowed).length} açık, {list.filter((p) => !p.allowed).length} kapalı</span>
        </div>
        <AdminForm action={addPublisher} submit="Ekle" reset>
          <input name="ad" required maxLength={80} className="adm-in w-56" placeholder="Yeni yayınevi adı" aria-label="Yeni yayınevi adı" />
        </AdminForm>
      </div>
      <div className="yp-table">
        <table className="adm" id="yayinevleri">
          <thead><tr><th>Yayınevi</th><th>Durum</th><th className="num">Seri</th><th className="num">Eşleşmeyen ürün</th><th /></tr></thead>
          <tbody>
            {list.map((p) => (
              <tr key={p.id} data-ara={p.name}>
                <td className="font-semibold">{p.allowed && p.series ? <Link href={`/yayinevi/${p.slug}`} target="_blank" className="hover:underline">{p.name}</Link> : p.name}</td>
                <td><span className={`mag-badge ${p.allowed ? "mag-badge-ok" : "mag-badge-muted"}`}>{p.allowed ? "Açık" : "Kapalı"}</span></td>
                <td className="num">{p.series}</td>
                <td className="num">{p.waiting}</td>
                <td className="num">
                  <AdminForm
                    key={String(p.allowed)} action={setPublisher} submit={p.allowed ? "Kapat" : "Aç"} variant="secondary"
                    confirm={p.allowed && p.series ? `${p.name} kapatılsın mı? ${p.series} serisi siteden kalkar.` : undefined}
                    values={{ id: p.id, acik: p.allowed ? 0 : 1 }}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
