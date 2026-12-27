import type { Metadata } from "next";
import Link from "next/link";
import { ContactForm } from "@/components/ContactForm";
import { PageBand, PageHero } from "@/components/PageBand";
import { CONTACT_TOPICS } from "@/lib/contact";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "İletişim",
  description: "Mangastik'e ulaş: hatalı fiyat veya bilgi bildirimi, telif ve içerik kaldırma talebi, KVKK başvurusu, iş birliği ve diğer sorular için iletişim formu.",
  path: "/iletisim",
});

export default function Page() {
  return (
    <>
      <PageHero tone="bot" crumbs={[{ label: "Ana sayfa", href: "/" }, { label: "İletişim" }]} title="İletişim" subtitle="Hata bildirimi, içerik kaldırma talebi, iş birliği veya sorun için bize yaz." />
      <PageBand tone="wh">
        <div className="mx-auto grid max-w-5xl gap-10 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <ContactForm topics={CONTACT_TOPICS} />
          <div className="space-y-5 text-[15px] leading-relaxed">
            <section className="space-y-1.5">
              <h2 className="font-display text-lg">Siparişinle ilgili mi?</h2>
              <p>Mangastik yeni ürün satmaz. Kitapçıdan verdiğin siparişin kargosu, iadesi ve ödemesi için alışveriş yaptığın mağazaya başvurmalısın.</p>
            </section>
            <section className="space-y-1.5">
              <h2 className="font-display text-lg">Hatalı fiyat mı gördün?</h2>
              <p>Cildin sayfa bağlantısını ve mağazanın adını yaz; eşleştirmeyi kontrol edip düzeltelim.</p>
            </section>
            <section className="space-y-1.5">
              <h2 className="font-display text-lg">Hak sahibi misin?</h2>
              <p>Kaldırılmasını istediğin içeriğin bağlantısını ve hak sahipliğini gösteren bilgiyi ekle.</p>
            </section>
            <p className="text-sm text-muted">
              Yazdıkların yalnızca başvurunu yanıtlamak için kullanılır ve en fazla bir yıl saklanır. Ayrıntılar <Link href="/gizlilik" className="underline underline-offset-4">gizlilik metninde</Link>.
            </p>
          </div>
        </div>
      </PageBand>
    </>
  );
}
