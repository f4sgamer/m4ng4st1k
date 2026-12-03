import Link from "next/link";
import { adminMails, adminStores, adminTotals } from "@/db/admin";
import { mailReady } from "@/lib/mail";
import { requireAdmin } from "@/lib/auth";

export default async function Page() {
  await requireAdmin();
  const [t, stores, mails] = await Promise.all([adminTotals(), adminStores(), adminMails()]);
  const NAMES: Record<string, string> = { running: "Sürüyor", success: "Başarılı", partial: "Eksik", failed: "Başarısız" };
  const MAIL: Record<string, string> = { pending: "Bekliyor", sent: "Gönderildi", failed: "Gönderilemedi" };
  const cells: [string, number | string][] = [["Üye", t.users], ["Doğrulanmış", t.verified], ["Bekleyen alarm", t.alerts], ["Gerçekleşen alarm", t.hits], ["Mağazaya tıklama (7 gün)", t.clicks7], ["Pazaryeri tıklama (7 gün)", t.partnerClicks7], ["Toplam tıklama", t.clicks + t.partnerClicks], ["Bekleyen e-posta", t.mailWait]];
  return (
    <>
      <dl className="mb-8 flex flex-wrap gap-x-10 gap-y-4">
        {cells.map(([k, v]) => <div key={k}><dt className="text-sm text-muted">{k}</dt><dd className="text-2xl font-semibold">{v}</dd></div>)}
      </dl>
      <p className="mb-8 text-sm">{t.pending > 0 && <><Link href="/yonetim/eslesmeler" className="underline">{t.pending} ürün eşleşme onayı bekliyor.</Link> </>}{t.nosum > 0 && <><Link href="/yonetim/seriler" className="underline">{t.nosum} serinin özeti yok.</Link> </>}{!mailReady() && "E-posta gönderimi kapalı: SMTP_URL ve MAIL_FROM ayarlanmamış."}</p>
      <h2 className="mb-2 text-lg font-semibold">Taramalar</h2>
      <div className="overflow-x-auto"><table className="adm">
        <thead><tr><th>Mağaza</th><th>Son çalışma</th><th>Sonuç</th><th>Görülen</th><th>Değişen</th><th>Hata</th><th>7 günde sorunlu</th><th>Eşleşen / ürün</th><th>Stokta</th><th>30 gün tıklama</th></tr></thead>
        <tbody>{stores.map((s) => (
          <tr key={s.id}><td>{s.name}{!s.active && <span className="text-muted"> (kapalı)</span>}</td><td>{s.started ?? "Hiç"}</td><td>{s.status ? NAMES[s.status] ?? s.status : ""}{s.lastError && <details><summary className="cursor-pointer text-muted">Son hata</summary><p className="max-w-sm break-words">{s.lastError}</p></details>}</td><td>{s.seen}</td><td>{s.updated}</td><td>{s.errors}</td><td>{s.failed7}</td><td>{s.matched} / {s.listings}</td><td>{s.inStock}</td><td>{s.clicks}</td></tr>
        ))}</tbody>
      </table></div>
      <h2 className="mt-10 mb-2 text-lg font-semibold">Son e-postalar</h2>
      {mails.length ? <div className="overflow-x-auto"><table className="adm"><thead><tr><th>Tarih</th><th>Konu</th><th>Durum</th><th>Deneme</th><th>Hata</th></tr></thead>
        <tbody>{mails.map((m) => <tr key={m.id}><td>{m.at}</td><td>{m.subject}</td><td>{MAIL[m.status] ?? m.status}</td><td>{m.attempts}</td><td>{m.error}</td></tr>)}</tbody></table></div> : <p className="text-sm text-muted">Henüz e-posta yok.</p>}
    </>
  );
}
