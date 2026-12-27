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
  const status = badge ?? (left === null || left > 60 ? null : left === 1 ? "yarın başlıyor" : `${left} gün kaldı`);
  return (
    <article className="mag-panel flex h-full min-w-0 flex-col p-5 sm:p-6">
      <div className="flex min-h-6 flex-wrap items-center justify-between gap-x-3 gap-y-2 text-sm">
        <p className="text-muted">{FAIR_KINDS[f.kind as keyof typeof FAIR_KINDS] ?? f.kind}</p>
        {status && (
          <p className="rounded-full bg-[var(--mag-yellow)] px-3 py-1.5 text-xs leading-none font-bold text-[#15152b]">{status}</p>
        )}
      </div>

      <h3 className="mt-3 text-xl leading-snug font-extrabold text-balance break-words">{f.name}</h3>
      <p className="mt-2 text-base font-bold">
        <time dateTime={f.startDate ?? undefined}>{formatFairDates(f.startDate, f.endDate)}</time>
      </p>

      <dl className="mt-5 space-y-4 border-t border-line pt-5 text-[15px] leading-relaxed">
        <div>
          <dt className="text-[13px] text-muted">Nerede</dt>
          <dd>
            <span className="font-bold">{f.venue}</span>
            <span className="block">{f.address ?? f.city}</span>
          </dd>
        </div>
        {f.organizer && (
          <div>
            <dt className="text-[13px] text-muted">Düzenleyen</dt>
            <dd>{f.organizer}</dd>
          </div>
        )}
        {f.note && (
          <div>
            <dt className="text-[13px] text-muted">Not</dt>
            <dd>{f.note}</dd>
          </div>
        )}
      </dl>

      <div className="mt-auto pt-6">
        <div className="flex flex-wrap gap-2">
          <a href={mapsUrl(f)} target="_blank" rel="noopener noreferrer" className="glass-btn px-3 text-[13px]">
            Yol tarifi
          </a>
          {f.startDate && st !== "past" && (
            <a href={`/fuar-takvimi/${f.slug}/takvime-ekle`} className="glass-btn px-3 text-[13px]" download>
              Takvime ekle
            </a>
          )}
          {f.website && (
            <a href={f.website} target="_blank" rel="noopener noreferrer" className="glass-btn px-3 text-[13px]">
              Resmî site
            </a>
          )}
        </div>
        <p className="mt-4 text-[13px] leading-relaxed text-muted">
          {f.verified ? "Resmî kaynaktan doğrulandı" : "Fuar takvimlerinden derlendi, resmî duyuruyu kontrol et"}
          {f.sourceName && (
            <span className="block">
              {"Kaynak: "}
              {f.sourceUrl ? (
                <a href={f.sourceUrl} target="_blank" rel="noopener noreferrer nofollow" className="underline underline-offset-2">
                  {f.sourceName}
                </a>
              ) : (
                f.sourceName
              )}
            </span>
          )}
        </p>
      </div>
    </article>
  );
}
