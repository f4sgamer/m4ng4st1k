import { FAIR_KINDS, daysUntil, fairStatus, formatFairDates, mapsUrl, type Fair, type FairStatus } from "@/lib/fairs";

const STATUS_LABEL: Record<FairStatus, string | null> = {
  ongoing: "şu an açık",
  upcoming: null,
  past: "sona erdi",
  tba: null,
};

export function FairCard({ f, today }: { f: Fair; today: string }) {
  const st = fairStatus(f, today);
  const badge = STATUS_LABEL[st];
  const left = st === "upcoming" && f.startDate ? daysUntil(f.startDate, today) : null;
  return (
    <article className="flex h-full min-w-0 flex-col border-t-[3px] border-current pt-3">
      <p className="mag-price text-xl">
        <time dateTime={f.startDate ?? undefined}>{formatFairDates(f.startDate, f.endDate)}</time>
      </p>
      <h3 className="mt-1.5 text-lg leading-snug font-extrabold break-words">{f.name}</h3>
      <p className="mt-0.5 text-[13px] text-muted">
        {FAIR_KINDS[f.kind as keyof typeof FAIR_KINDS] ?? f.kind}, {f.city}
        {(badge || (left !== null && left <= 60)) && (
          <b className="text-ink">
            {" · "}
            {badge ? badge : left === 1 ? "yarın başlıyor" : `${left} gün kaldı`}
          </b>
        )}
      </p>

      <dl className="mt-3 space-y-1 text-[13px] leading-relaxed">
        <div>
          <dt className="sr-only">Mekân</dt>
          <dd className="font-bold">{f.venue}</dd>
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
            <dd className="inline">{f.organizer}</dd>
          </div>
        )}
      </dl>

      {f.note && <p className="mt-2 text-[13px] leading-relaxed">{f.note}</p>}

      <div className="mt-auto pt-4">
        <div className="flex flex-wrap gap-2">
          <a href={mapsUrl(f)} target="_blank" rel="noopener noreferrer" className="glass-btn min-h-9 px-3 py-1 text-xs">
            Yol tarifi
          </a>
          {f.startDate && st !== "past" && (
            <a href={`/fuar-takvimi/${f.slug}/takvime-ekle`} className="glass-btn min-h-9 px-3 py-1 text-xs" download>
              Takvime ekle
            </a>
          )}
          {f.website && (
            <a href={f.website} target="_blank" rel="noopener noreferrer" className="glass-btn min-h-9 px-3 py-1 text-xs">
              Resmî site
            </a>
          )}
        </div>
        <p className="mt-2.5 text-xs text-muted">
          {f.verified ? "Resmî kaynaktan doğrulandı" : "Fuar takvimlerinden derlendi, resmî duyuruyu kontrol et"}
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
