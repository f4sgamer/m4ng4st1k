import type { Metadata } from "next";
import { PageBand } from "@/components/PageBand";
import { OfflineView } from "./OfflineView";

export const metadata: Metadata = { title: "Çevrimdışı", robots: { index: false, follow: false } };

/** Service worker, internet yokken önbellekte olmayan bir sayfa istendiğinde bu sayfayı gösterir. */
export default function Page() {
  return (
    <PageBand tone="yl" className="!py-12 sm:!py-20">
      <div className="mag-panel-hard mx-auto max-w-xl p-7 sm:p-10">
        <span className="mag-badge mag-badge-new font-display text-lg">Çevrimdışı</span>
        <h1 className="font-display mt-4 text-3xl sm:text-4xl">İnternet bağlantısı yok</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted sm:text-base">
          Bu sayfa henüz cihazına kaydedilmemiş. Daha önce açtığın sayfalar ve kapaklar internet olmadan da açılır;
          bağlantı gelince güncel fiyatlar otomatik yüklenir.
        </p>
        <OfflineView />
      </div>
    </PageBand>
  );
}
