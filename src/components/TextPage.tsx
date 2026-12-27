import { PageBand, PageHero } from "@/components/PageBand";

/** Kurumsal metin sayfaları (hakkımızda, koşullar). */
export function TextPage({ title, subtitle, sections, children }: { title: string; subtitle: string; sections: { title: string; body: React.ReactNode }[]; children?: React.ReactNode }) {
  return (
    <>
      <PageHero tone="bot" crumbs={[{ label: "Ana sayfa", href: "/" }, { label: title }]} title={title} subtitle={subtitle} />
      <PageBand tone="wh">
        <article className="mx-auto max-w-3xl text-[15.5px] leading-[1.75]">
          {sections.map((s) => (
            <section key={s.title} className="mb-8 space-y-3 border-b border-[var(--glass-border)] pb-8 last:border-0">
              <h2 className="font-display text-xl">{s.title}</h2>
              {s.body}
            </section>
          ))}
          {children}
        </article>
      </PageBand>
    </>
  );
}
