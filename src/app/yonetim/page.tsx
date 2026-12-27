import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { AdminTabs, pickTab, Stats } from "@/components/AdminTabs";
import { StoreLogo } from "@/components/StoreLogo";
import { adminCounts, adminMails, adminStores, adminTotals } from "@/db/admin";
import { getAiSettings } from "@/ingest/ai-matcher";
import { getAiConfig } from "@/lib/ai-config";
import { mailReady } from "@/lib/mail";
import { requireAdmin } from "@/lib/auth";

const RUN: Record<string, [string, string]> = {
  running: ["Sürüyor", "mag-badge-info"], success: ["Başarılı", "mag-badge-ok"], partial: ["Eksik", "mag-badge-yl"], failed: ["Başarısız", "mag-badge-new"],
};
const MAIL: Record<string, [string, string]> = {
  pending: ["Bekliyor", "mag-badge-yl"], sent: ["Gönderildi", "mag-badge-ok"], failed: ["Gönderilemedi", "mag-badge-new"],
};

export default async function Page({ searchParams }: { searchParams: Promise<{ sekme?: string }> }) {
  await requireAdmin();
  const tab = pickTab((await searchParams).sekme, ["taramalar", "e-postalar"] as const);
  const [t, c, stores, mails, aiCfg, assistantCfg] = await Promise.all([
    adminTotals(), adminCounts(), adminStores(), adminMails(), getAiSettings(), getAiConfig(),
  ]);

  // Sıra önem sırasıdır: önce insan bekleyenler, sonra bozulanlar, sonra katalog işi.
  const todo: { n?: number; text: string; href: string; urgent?: boolean }[] = [
    ...(c.messages ? [{ n: c.messages, text: "yanıt bekleyen iletişim mesajı", href: "/yonetim/mesajlar", urgent: true }] : []),
    ...(c.community ? [{ n: c.community, text: "açık topluluk şikâyeti", href: "/yonetim/topluluk", urgent: true }] : []),
    ...(c.market ? [{ n: c.market, text: "ikinci el talebi (yükleme, anlaşmazlık, şikâyet)", href: "/yonetim/ikinci-el", urgent: true }] : []),
    ...(c.stores ? [{ n: c.stores, text: "mağazanın son taraması başarısız", href: "/yonetim#taramalar", urgent: true }] : []),
    ...(c.mails ? [{ n: c.mails, text: "e-posta gönderilemedi", href: "/yonetim?sekme=e-postalar", urgent: true }] : []),
    ...(c.matches ? [{ n: c.matches, text: "eşleşme bekleyen ürün", href: "/yonetim/eslesmeler" }] : []),
    ...(c.series ? [{ n: c.series, text: "seride özet veya raf eksik", href: "/yonetim/seriler" }] : []),
    ...(assistantCfg.configured ? [] : [{ text: "Öneri asistanı için AI anahtarı tanımlı değil", href: "/yonetim/asistan" }]),
    ...(aiCfg.autoEnabled ? [] : [{ text: "Otomatik eşleştirme kapalı", href: "/yonetim/eslesmeler?sekme=ayarlar" }]),
  ];
  // Sorunlu mağazalar üstte
  const rank = (s: (typeof stores)[number]) => (!s.active ? 3 : s.status === "failed" ? 0 : s.status === "partial" ? 1 : 2);
  const sorted = [...stores].sort((a, b) => rank(a) - rank(b));

  return (
    <div className="space-y-6">
      <section className="space-y-2">
        <h2 className="mag-section-h2">Yapılacaklar</h2>
        {todo.length ? (
          <ul className="yp-todo">
            {todo.map((x) => (
              <li key={x.text}>
                <Link href={x.href}>
                  <span className={`yp-n ${x.urgent ? "yp-n-urgent" : ""}`}>{x.n ?? "!"}</span> {x.text} <ChevronRight aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        ) : <p className="mag-panel p-4 text-muted">Bekleyen iş yok.</p>}
        {!mailReady() && <p className="text-price">E-posta gönderimi kapalı: sunucuda SMTP tanımlı değil.</p>}
      </section>

      <Stats items={[
        ["Üye", t.users, `${t.verified} doğrulanmış`],
        ["Bekleyen alarm", t.alerts, `${t.hits} gerçekleşen`],
        ["Mağazaya tıklama", t.clicks7, "son 7 gün"],
        ["Pazaryeri tıklama", t.partnerClicks7, "son 7 gün"],
        ["AI işlemi", t.aiAuto30, `son 30 gün, ${t.aiPages30} yeni sayfa`],
      ]} />

      <section id="taramalar" className="scroll-mt-16 space-y-3">
        <AdminTabs base="/yonetim" active={tab} tabs={[{ key: "taramalar", label: "Mağaza taramaları", count: c.stores }, { key: "e-postalar", label: "Son e-postalar", count: c.mails }]} />
        {tab === "taramalar" ? (
          <div className="yp-table">
            <table className="adm">
              <thead>
                <tr>
                  <th>Mağaza</th><th>Son tarama</th><th>Sonuç</th><th className="num">Görülen</th><th className="num">Değişen</th><th className="num">Hata</th>
                  <th className="num">7 günde sorunlu</th><th className="num">Eşleşen / ürün</th><th className="num">Stokta</th><th className="num">Tıklama (30 gün)</th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((s) => (
                  <tr key={s.id}>
                    <td className="font-semibold whitespace-nowrap">
                      <span className="inline-flex items-center gap-2">
                        <StoreLogo slug={s.slug} name={s.name} size="sm" /> {s.name}
                        {!s.active && <span className="mag-badge mag-badge-muted">Kapalı</span>}
                      </span>
                    </td>
                    <td className="whitespace-nowrap text-muted">{s.started ?? "Hiç"}</td>
                    <td>
                      {s.status && <span className={`mag-badge ${RUN[s.status]?.[1] ?? "mag-badge-muted"}`}>{RUN[s.status]?.[0] ?? s.status}</span>}
                      {s.lastError && (
                        <details>
                          <summary className="cursor-pointer text-xs text-price">Son hata</summary>
                          <p className="max-w-sm text-xs break-words text-muted">{s.lastError}</p>
                        </details>
                      )}
                    </td>
                    <td className="num">{s.seen}</td>
                    <td className="num">{s.updated}</td>
                    <td className={`num ${(s.errors ?? 0) > 0 ? "font-semibold text-price" : ""}`}>{s.errors}</td>
                    <td className="num">{s.failed7}</td>
                    <td className="num whitespace-nowrap">{s.matched} / {s.listings}</td>
                    <td className="num">{s.inStock}</td>
                    <td className="num">{s.clicks}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="yp-table">
            <table className="adm">
              <thead><tr><th>Tarih</th><th>Konu</th><th>Durum</th><th className="num">Deneme</th><th>Hata</th></tr></thead>
              <tbody>
                {mails.map((m) => (
                  <tr key={m.id}>
                    <td className="whitespace-nowrap text-muted">{m.at}</td>
                    <td>{m.subject}</td>
                    <td><span className={`mag-badge ${MAIL[m.status]?.[1] ?? "mag-badge-muted"}`}>{MAIL[m.status]?.[0] ?? m.status}</span></td>
                    <td className="num">{m.attempts}</td>
                    <td className="max-w-sm text-xs break-words text-price">{m.error}</td>
                  </tr>
                ))}
                {!mails.length && <tr><td colSpan={5} className="text-muted">Henüz e-posta yok.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
