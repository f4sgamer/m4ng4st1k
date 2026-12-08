import type { Metadata } from "next";
import Link from "next/link";
import { PageBand, PageHero } from "@/components/PageBand";
import { SITE_URL } from "@/lib/config";
import { FairCard } from "@/components/FairCalendar";
import { FAIR_KINDS, fairStatus, isFairKind, publicFairs, todayTr, type Fair } from "@/lib/fairs";
import { pageMeta } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMeta({
  title: "Anime Fuarları ve Kitap Fuarları Takvimi 2026–2027 — Tarih ve Adresler",
  description:
    "Türkiye'de düzenlenecek kitap fuarları ve anime/manga etkinlikleri: İstanbul, Ankara, İzmir, Bursa, Adana, Antalya ve daha fazlası. Tarihler, fuar alanı adresleri, harita ve takvime ekleme.",
  path: "/anime-fuarlari",
  keywords: ["kitap fuarı", "kitap fuarları 2027", "tüyap kitap fuarı", "istanbul kitap fuarı", "ankara kitap fuarı", "fuar takvimi", "anime fuarı"],
});

type Props = { searchParams: Promise<{ tur?: string; sehir?: string }> };

export default async function AnimeFairsPage({ searchParams }: Props) {
  const sp = await searchParams;
  const kind = sp.tur && isFairKind(sp.tur) ? sp.tur : null;
  const city = sp.sehir?.trim() || null;
  const today = todayTr();

  const all = await publicFairs();
  const cities = [...new Set(all.map((f) => f.city))].sort((a, b) => a.localeCompare(b, "tr"));
  const kinds = Object.keys(FAIR_KINDS).filter((k) => all.some((f) => f.kind === k));
  const list = all.filter((f) => (!kind || f.kind === kind) && (!city || f.city === city));

  const ongoing = list.filter((f) => fairStatus(f, today) === "ongoing");
  const upcoming = list.filter((f) => fairStatus(f, today) === "upcoming");
  const tba = list.filter((f) => fairStatus(f, today) === "tba");
  const past = list.filter((f) => fairStatus(f, today) === "past").reverse();

  const href = (opts: { tur?: string | null; sehir?: string | null }) => {
    const p = new URLSearchParams();
    const t = opts.tur !== undefined ? opts.tur : kind;
    const c = opts.sehir !== undefined ? opts.sehir : city;
    if (t) p.set("tur", t);
    if (c) p.set("sehir", c);
    const qs = p.toString();
    return qs ? `/anime-fuarlari?${qs}` : "/anime-fuarlari";
  };

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Ana sayfa", item: `${SITE_URL}/` },
        { "@type": "ListItem", position: 2, name: "Anime Fuarları", item: `${SITE_URL}/anime-fuarlari` },
      ],
    },
    ...[...ongoing, ...upcoming].map((f) => ({
      "@context": "https://schema.org",
      "@type": "Event",
      name: f.name,
      startDate: f.startDate,
      endDate: f.endDate ?? f.startDate,
      eventStatus: "https://schema.org/EventScheduled",
      eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
      location: {
        "@type": "Place",
        name: f.venue,
        address: { "@type": "PostalAddress", streetAddress: f.address ?? undefined, addressLocality: f.city, addressCountry: "TR" },
      },
      ...(f.organizer ? { organizer: { "@type": "Organization", name: f.organizer, url: f.website ?? undefined } } : {}),
      ...(f.website ? { url: f.website } : {}),
    })),
  ];

  const Grid = ({ items }: { items: Fair[] }) => (
    <ul className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
      {items.map((f) => (
        <li key={f.id} className="min-w-0">
          <FairCard f={f} today={today} />
        </li>
      ))}
    </ul>
  );

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />

      <PageHero
        tone="yl"
        crumbs={[{ label: "Ana sayfa", href: "/" }, { label: "Anime Fuarları" }]}
        eyebrow={
          <span className="mag-badge mag-badge-ink">
            <span className="size-2 rounded-full bg-[var(--mag-yellow)]" aria-hidden />
            {ongoing.length + upcoming.length} yaklaşan fuar · {cities.length} şehir
          </span>
        }
        title="Anime Fuarları"
        subtitle="Türkiye'deki anime/manga etkinlikleri ve kitap fuarlarının takvimi: tarihler, fuar alanı adresleri, yol tarifi ve tek tıkla takvime ekleme."
      >
        <div className="space-y-2 pt-1">
          {kinds.length > 1 && (
            <nav aria-label="Fuar türü" className="mag-tabs">
              <Link href={href({ tur: null })} className={`tab text-xs ${!kind ? "tab-on" : ""}`}>Tüm türler</Link>
              {kinds.map((k) => (
                <Link key={k} href={href({ tur: k })} className={`tab text-xs ${kind === k ? "tab-on" : ""}`}>
                  {FAIR_KINDS[k as keyof typeof FAIR_KINDS]}
                </Link>
              ))}
            </nav>
          )}
          {cities.length > 1 && (
            <nav aria-label="Şehir" className="mag-tabs">
              <Link href={href({ sehir: null })} className={`tab text-xs ${!city ? "tab-on" : ""}`}>Tüm şehirler</Link>
              {cities.map((c) => (
                <Link key={c} href={href({ sehir: c })} className={`tab text-xs ${city === c ? "tab-on" : ""}`}>
                  {c}
                </Link>
              ))}
            </nav>
          )}
        </div>
      </PageHero>

      <PageBand tone="wh" innerClassName="space-y-10">
        {!list.length && (
          <div className="mag-panel p-10 text-center">
            <p className="text-sm text-muted">Bu filtreye uyan fuar bulunamadı.</p>
            <Link href="/anime-fuarlari" className="btn-primary mt-4 text-xs">Tüm fuarları göster</Link>
          </div>
        )}

        {ongoing.length > 0 && (
          <section aria-labelledby="devam" className="space-y-4">
            <h2 id="devam" className="mag-section-h2">Şu an devam eden fuarlar</h2>
            <Grid items={ongoing} />
          </section>
        )}

        {upcoming.length > 0 && (
          <section aria-labelledby="yaklasan" className="space-y-4">
            <h2 id="yaklasan" className="mag-section-h2">Yaklaşan fuarlar</h2>
            <Grid items={upcoming} />
          </section>
        )}

        {tba.length > 0 && (
          <section aria-labelledby="tarih-bekleniyor" className="space-y-4">
            <h2 id="tarih-bekleniyor" className="mag-section-h2">Tarihi henüz açıklanmayanlar</h2>
            <Grid items={tba} />
          </section>
        )}

        {past.length > 0 && (
          <details className="mag-panel p-5">
            <summary className="cursor-pointer text-sm font-extrabold">Son bir yılda sona eren fuarlar ({past.length})</summary>
            <div className="mt-5">
              <Grid items={past} />
            </div>
          </details>
        )}

        <section className="mag-panel space-y-2 p-5 text-xs leading-relaxed text-muted sm:p-6">
          <h2 className="font-display text-base">Fuara gitmeden önce</h2>
          <p>
            Tarihler, saatler ve giriş koşulları düzenleyiciler tarafından değiştirilebilir. Her kartta bilginin alındığı kaynak yer
            alır; yola çıkmadan önce fuarın resmî sitesinden güncel duyuruyu kontrol etmeni öneririz.
          </p>
          <p>
            Fuarda alacağın mangaların fiyatlarını önceden <Link href="/manga" className="book-a">seriler</Link> sayfasından
            karşılaştırabilir, almak istediklerini <Link href="/kitapligim" className="book-a">kitaplığına</Link> ekleyebilirsin.
          </p>
        </section>
      </PageBand>
    </>
  );
}
