import { FAIR_KINDS, daysUntil, fairStatus, formatFairDates, mapsUrl, type Fair, type FairStatus } from "@/lib/fairs";

const STATUS_BADGE: Record<FairStatus, { label: string; cls: string } | null> = {
  ongoing: { label: "Şu an devam ediyor", cls: "mag-badge-ok" },
  upcoming: null,
  past: { label: "Sona erdi", cls: "mag-badge-muted" },
  tba: { label: "Tarih bekleniyor", cls: "mag-badge-yl" },
};

export function FairCard({ f, today }: { f: Fair; today: string }) {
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

/** Fuar takvimi: devam eden, yaklaşan, tarihi bekleyen ve sona eren fuarlar (schema.org Event verisiyle). */
export function FairCalendar({ fairs, today }: { fairs: Fair[]; today: string }) {
  const by = (st: FairStatus) => fairs.filter((f) => fairStatus(f, today) === st);
  const ongoing = by("ongoing"), upcoming = by("upcoming"), tba = by("tba"), past = by("past").reverse();

  const events = [...ongoing, ...upcoming].map((f) => ({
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
  }));

  const Grid = ({ items }: { items: Fair[] }) => (
    <ul className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
      {items.map((f) => (
        <li key={f.id} className="min-w-0">
          <FairCard f={f} today={today} />
        </li>
      ))}
    </ul>
  );

  if (!fairs.length) return null;
  return (
    <div className="space-y-8">
      {events.length > 0 && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(events).replace(/</g, "\\u003c") }} />
      )}
      {ongoing.length > 0 && (
        <section aria-labelledby="fuar-devam" className="space-y-4">
          <h3 id="fuar-devam" className="font-display text-lg">Şu an devam eden fuarlar</h3>
          <Grid items={ongoing} />
        </section>
      )}
      {upcoming.length > 0 && (
        <section aria-labelledby="fuar-yaklasan" className="space-y-4">
          <h3 id="fuar-yaklasan" className="font-display text-lg">Yaklaşan fuarlar</h3>
          <Grid items={upcoming} />
        </section>
      )}
      {tba.length > 0 && (
        <section aria-labelledby="fuar-tba" className="space-y-4">
          <h3 id="fuar-tba" className="font-display text-lg">Tarihi henüz açıklanmayanlar</h3>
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
      <p className="text-xs leading-relaxed text-muted">
        Tarihler, saatler ve giriş koşulları düzenleyiciler tarafından değiştirilebilir. Her kartta bilginin alındığı kaynak yer
        alır; yola çıkmadan önce fuarın resmî sitesinden güncel duyuruyu kontrol etmeni öneririz.
      </p>
    </div>
  );
}
