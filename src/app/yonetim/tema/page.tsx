import { AdminForm } from "@/components/AdminForm";
import { requireAdmin } from "@/lib/auth";
import { formatFairDates, todayTr } from "@/lib/fairs";
import { effectiveMode, resolveSeason, SEASON_KEYS, SEASONS, upcomingSeasons } from "@/lib/season";
import { getSeasonSettings } from "@/lib/season-server";
import { previewSeason, saveSeason } from "../islemler";

export const dynamic = "force-dynamic";

export default async function Page() {
  await requireAdmin();
  const settings = await getSeasonSettings();
  const today = todayTr();
  const mode = effectiveMode(settings, today);
  const live = resolveSeason(settings, today);
  const options = [
    { value: "auto", label: "Otomatik", note: "Takvime göre kendiliğinden değişir" },
    { value: "off", label: "Kapalı", note: "Süsleme yok, sitenin normal hâli" },
    ...SEASON_KEYS.map((k) => ({ value: k, label: SEASONS[k].label, note: SEASONS[k].look })),
  ];

  return (
    <div className="space-y-8">
      <p className="mag-panel border-l-4 border-l-accent2 p-4 text-sm">
        Şu an sitede: <b>{live ? SEASONS[live.key].label : "Tema yok"}</b> ({mode === "auto" ? "otomatik" : "elle seçildi"}
        {mode !== "auto" && settings.until ? `, son gün ${formatFairDates(settings.until, settings.until)}` : ""}).
      </p>

      <section className="mag-panel space-y-5 p-5">
        <h2 className="mag-section-h2">Tema seçimi</h2>
        <AdminForm action={saveSeason} submit="Kaydet ve yayınla" className="space-y-5">
          <fieldset className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <legend className="sr-only">Sitede gösterilecek tema</legend>
            {options.map((o) => (
              <label key={o.value} className="flex cursor-pointer items-start gap-3 rounded-xl border border-line p-3 has-checked:border-accent2 has-checked:ring-2 has-checked:ring-accent2">
                <input type="radio" name="mod" value={o.value} defaultChecked={mode === o.value} className="mt-1 size-4 shrink-0 accent-accent2" />
                <span className="min-w-0 flex-1">
                  <b className="block text-sm">{o.label}</b>
                  <span className="block text-xs text-muted">{o.note}</span>
                </span>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {o.value in SEASONS && <img src={`/mevsim/${o.value}-sus.svg`} alt="" width={36} height={36} className="shrink-0" />}
              </label>
            ))}
          </fieldset>

          <label className="block w-fit">
            <span className="adm-lab">Elle seçimin son günü (boş bırakırsan sen değiştirene kadar kalır)</span>
            <input name="bitis" type="date" min={today} defaultValue={mode === "auto" ? "" : settings.until ?? ""} className="adm-in" />
          </label>

          <label className="flex min-h-10 items-center gap-2 text-sm font-semibold">
            <input type="checkbox" name="efekt" value="1" defaultChecked={settings.effects} className="size-4 accent-accent2" />
            Hareketli efektler (kar, yaprak, konfeti)
          </label>

          <fieldset className="space-y-1">
            <legend className="adm-lab">Otomatik takvimde kullanılacak temalar</legend>
            <div className="flex flex-wrap gap-x-6">
              {SEASON_KEYS.map((k) => (
                <label key={k} className="flex min-h-10 items-center gap-2 text-sm font-semibold">
                  <input type="checkbox" name="otomatik" value={k} defaultChecked={!settings.disabled.includes(k)} className="size-4 accent-accent2" />
                  {SEASONS[k].label}
                </label>
              ))}
            </div>
          </fieldset>
        </AdminForm>
      </section>

      <section className="mag-panel space-y-4 p-5">
        <h2 className="mag-section-h2">Önizleme</h2>
        <p className="text-sm text-muted">Ana sayfayı seçtiğin temayla açar. Ziyaretçiler görmez, yayındaki tema değişmez.</p>
        <div className="flex flex-wrap gap-3">
          {SEASON_KEYS.map((k) => <AdminForm key={k} action={previewSeason} submit={SEASONS[k].label} variant="secondary" values={{ tema: k }} />)}
        </div>
      </section>

      <section className="mag-panel space-y-4 p-5">
        <h2 className="mag-section-h2">Otomatik takvim (önümüzdeki 12 ay)</h2>
        <ul className="divide-y divide-line text-sm">
          {upcomingSeasons(today, settings.disabled).map((p) => (
            <li key={p.start} className="flex flex-wrap justify-between gap-2 py-2">
              <b>{SEASONS[p.key].label}</b>
              <span>{formatFairDates(p.start, p.end)}</span>
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted">
          Dini günler hicri takvimden hesaplanır; 2027 tarihleri Diyanet takvimiyle aynıdır. Sonraki yıllarda bir günlük kayma görürsen temayı elle seçebilirsin.
        </p>
      </section>
    </div>
  );
}
