import type { Metadata } from "next";
import Link from "next/link";
import { PageBand, PageHero } from "@/components/PageBand";
import { SITE_URL } from "@/lib/config";
import {
  daysUntil,
  FAIR_KINDS,
  fairStatus,
  formatFairDates,
  isFairKind,
  mapsUrl,
  publicFairs,
  todayTr,
  type Fair,
  type FairStatus,
} from "@/lib/fairs";
import { pageMeta } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMeta({
  title: "Kitap Fuarları Takvimi 2026–2027 — Türkiye'deki Kitap ve Anime Fuarları, Tarih ve Adresleri",
  description:
    "Türkiye'de düzenlenecek kitap fuarları ve anime/manga etkinlikleri: İstanbul, Ankara, İzmir, Bursa, Adana, Antalya ve daha fazlası. Tarihler, fuar alanı adresleri, harita ve takvime ekleme.",
  path: "/fuar-takvimi",
  keywords: ["kitap fuarı", "kitap fuarları 2027", "tüyap kitap fuarı", "istanbul kitap fuarı", "ankara kitap fuarı", "fuar takvimi", "anime fuarı"],
});

type Props = { searchParams: Promise<{ tur?: string; sehir?: string }> };

const STATUS_BADGE: Record<FairStatus, { label: string; cls: string } | null> = {
  ongoing: { label: "Şu an devam ediyor", cls: "mag-badge-ok" },
  upcoming: null,
  past: { label: "Sona erdi", cls: "mag-badge-muted" },
  tba: { label: "Tarih bekleniyor", cls: "mag-badge-yl" },
};

function FairCard({ f, today }: { f: Fair; today: string }) {
  const st = fairStatus(f, today);
  const badge = STATUS_BADGE[st];
  const left = st === "upcoming" && f.startDate ? daysUntil(f.startDate, today) : null;
  return (
    <article className="glass-card flex h-full min-w-0 flex-col p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <span className="mag-badge mag-badge-ink">{FAIR_KINDS[f.kind as keyof typeof FAIR_KINDS] ?? f.kind}</span>
        <span className="mag-badge mag-badge-muted">{f.city}</span>
        {badge && <span className={`mag-badge ${badge.cls}`}>{badge.label}</span>}
        {left !== null && (
          <span className="mag-badge mag-badge-yl">{left === 1 ? "Yarın başlıyor" : `${left} gün kaldı`}</span>
        )}
      </div>

      <h3 className="mt-3 break-words font-display text-lg leading-snug">{f.name}</h3>
      <p className="mt-1.5 text-sm font-extrabold">
        <time dateTime={f.startDate ?? undefined}>{formatFairDates(f.startDate, f.endDate)}</time>
      </p>

      <dl className="mt-3 space-y-1.5 text-xs leading-relaxed">
        <div>
          <dt className="sr-only">Mekân</dt>
          <dd className="font-bold">📍 {f.venue}</dd>
        </div>
        {f.address && (
          <div>
            <dt className="sr-only">Adres</dt>
            <dd className="text-muted">{f.address}</dd>
          </div>
        )}
        {f.organizer && (
          <div className="text-muted">
            <dt className="inline">Düzenleyen: </dt>
            <dd className="inline font-semibold">{f.organizer}</dd>
          </div>
        )}
      </dl>

      {f.note && <p className="mt-3 border-l-4 border-[var(--mag-border)] px-3 py-1.5 text-xs leading-relaxed">{f.note}</p>}

      <div className="mt-auto pt-4">
        <div className="flex flex-wrap gap-2 border-t-2 border-line pt-3.5">
          <a href={mapsUrl(f)} target="_blank" rel="noopener noreferrer" className="glass-btn min-h-9 px-3 py-1 text-xs">
            🗺️ Yol tarifi
          </a>
          {f.startDate && st !== "past" && (
            <a href={`/fuar-takvimi/${f.slug}/takvime-ekle`} className="glass-btn min-h-9 px-3 py-1 text-xs" download>
              📅 Takvime ekle
            </a>
          )}
          {f.website && (
            <a href={f.website} target="_blank" rel="noopener noreferrer" className="glass-btn min-h-9 px-3 py-1 text-xs">
              Resmî site ↗
            </a>
          )}
        </div>
        <p className="mt-2.5 text-[11px] text-muted">
          {f.verified ? "✓ Resmî kaynaktan doğrulandı" : "Fuar takvimlerinden derlendi, resmî duyuruyu kontrol et"}
          {f.sourceName && (
            <>
              {" · "}
              {f.sourceUrl ? (
                <a href={f.sourceUrl} target="_blank" rel="noopener noreferrer nofollow" className="underline underline-offset-2">
                  {f.sourceName}
                </a>
              ) : (
                f.sourceName
              )}
            </>
          )}
        </p>
      </div>
    </article>
  );
}

export default async function FairCalendarPage({ searchParams }: Props) {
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
    return qs ? `/fuar-takvimi?${qs}` : "/fuar-takvimi";
  };

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Ana sayfa", item: `${SITE_URL}/` },
        { "@type": "ListItem", position: 2, name: "Fuar Takvimi", item: `${SITE_URL}/fuar-takvimi` },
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
        crumbs={[{ label: "Ana sayfa", href: "/" }, { label: "Fuar Takvimi" }]}
        eyebrow={
          <span className="mag-badge mag-badge-ink">
            <span className="size-2 rounded-full bg-[var(--mag-yellow)]" aria-hidden />
            {ongoing.length + upcoming.length} yaklaşan fuar · {cities.length} şehir
          </span>
        }
        title="Kitap ve Anime Fuarları Takvimi"
        subtitle="Türkiye'de düzenlenecek kitap fuarları ve anime/manga etkinlikleri; tarihleri, fuar alanı adresleri, yol tarifi ve tek tıkla takvime ekleme."
        actions={
          <Link href="/anime-fuarlari" className="glass-btn text-xs">
            🎪 Anime fuarı haberleri
          </Link>
        }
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
            <Link href="/fuar-takvimi" className="btn-primary mt-4 text-xs">Tüm fuarları göster</Link>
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
