"use client";
import { useEffect, useMemo, useState } from "react";
import type { PersonalShelfItem } from "@/lib/shelf";
import {
  MAX_PINNED,
  SHELF_GROUPS,
  SHELF_SORTS,
  SHELF_THEMES,
  SHELF_VIEWS,
  type ShelfPrefs,
  type ShelfTheme,
} from "@/lib/shelf-prefs";
import { fold } from "@/lib/text";

/**
 * "Rafını özelleştir" çekmecesi. Yapılan her seçim kitaplıkta anında önizlenir;
 * Kaydet'e basınca tercih hesaba yazılır ve herkese açık raf da aynı görünür.
 */
export function ShelfCustomizer({
  prefs,
  items,
  onChange,
  onSave,
  onCancel,
  saving,
  msg,
}: {
  prefs: ShelfPrefs;
  items: PersonalShelfItem[];
  onChange: (p: ShelfPrefs) => void;
  onSave: () => void;
  onCancel: () => void;
  saving: boolean;
  msg: string | null;
}) {
  const [pinQ, setPinQ] = useState("");
  const set = <K extends keyof ShelfPrefs>(k: K, v: ShelfPrefs[K]) => onChange({ ...prefs, [k]: v });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [onCancel]);

  const pinList = useMemo(() => {
    const w = fold(pinQ).split(" ").filter(Boolean);
    return [...items]
      .sort((a, b) => Number(prefs.pinned.includes(b.id)) - Number(prefs.pinned.includes(a.id)) || a.name.localeCompare(b.name, "tr"))
      .filter((i) => !w.length || w.every((x) => i.find.includes(x)))
      .slice(0, 40);
  }, [items, pinQ, prefs.pinned]);

  const togglePin = (id: number) => {
    const on = prefs.pinned.includes(id);
    if (!on && prefs.pinned.length >= MAX_PINNED) return;
    set("pinned", on ? prefs.pinned.filter((x) => x !== id) : [...prefs.pinned, id]);
  };

  return (
    <div className="fixed inset-0 z-[65] flex justify-end bg-black/40" onClick={onCancel}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Rafını özelleştir"
        className="shelf-drawer flex h-full w-full max-w-md flex-col border-l-[3px] border-(--glass-border) bg-(--c-card-solid) text-(--c-text)"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between gap-3 border-b-[3px] border-(--glass-border) bg-(--mag-yl-bg) px-5 py-3.5 text-(--mag-yl-ink)">
          <div>
            <h2 className="font-display text-xl">Rafını özelleştir</h2>
            <p className="text-xs font-semibold opacity-80">Değişiklikler canlı önizlenir</p>
          </div>
          <button type="button" onClick={onCancel} className="glass-btn !min-h-9 text-xs" aria-label="Kapat">
            ✕
          </button>
        </header>

        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
          <section>
            <h3 className="cz-h">Tema</h3>
            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(SHELF_THEMES) as ShelfTheme[]).map((t) => {
                const th = SHELF_THEMES[t];
                const on = prefs.theme === t;
                return (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={on}
                    onClick={() => set("theme", t)}
                    className={`cz-theme ${on ? "cz-on" : ""}`}
                  >
                    <span className="cz-swatch" aria-hidden>
                      {th.swatch.map((c) => (
                        <i key={c} style={{ background: c }} />
                      ))}
                    </span>
                    <b>{th.label}</b>
                    <small>{th.hint}</small>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="grid grid-cols-2 gap-4">
            <Choice label="Görünüm" value={prefs.view} options={SHELF_VIEWS} onPick={(v) => set("view", v)} />
            <Choice label="Raflara ayır" value={prefs.group} options={SHELF_GROUPS} onPick={(v) => set("group", v)} />
            <div className="col-span-2">
              <Choice label="Sıralama" value={prefs.sort} options={SHELF_SORTS} onPick={(v) => set("sort", v)} grid />
            </div>
          </section>

          <section className="space-y-2.5">
            <h3 className="cz-h">Süsleme</h3>
            <Toggle on={prefs.decor} onToggle={(v) => set("decor", v)} label="Raflara biblo koy" hint="Saksı, uyuyan kedi, mum, dilek bebeği…" />
            <Toggle on={prefs.ambient} onToggle={(v) => set("ambient", v)} label="Ortam animasyonu" hint="Sakura yaprakları, ateş böcekleri, kabarcıklar" />
          </section>

          <section className="space-y-3">
            <h3 className="cz-h">Rafının kimliği</h3>
            <label className="block">
              <span className="adm-lab">Raf adı</span>
              <input
                value={prefs.title}
                maxLength={48}
                onChange={(e) => set("title", e.target.value)}
                placeholder="ör. Gece Yarısı Okuma Köşem"
                className="mag-input w-full"
              />
            </label>
            <label className="block">
              <span className="adm-lab">Kısa tanıtım ({prefs.bio.length}/180)</span>
              <textarea
                value={prefs.bio}
                maxLength={180}
                rows={3}
                onChange={(e) => set("bio", e.target.value)}
                placeholder="Seinen ve korku tutkunu. Junji Ito'nun her şeyi rafımda…"
                className="mag-input w-full resize-none"
              />
            </label>
          </section>

          <section>
            <h3 className="cz-h">{new Date().getFullYear()} hedefin</h3>
            <p className="mb-2 text-xs text-muted">Bu yıl rafına kaç cilt eklemek istiyorsun? İlerlemen halka grafikte görünür.</p>
            <div className="flex flex-wrap items-center gap-2">
              {[0, 24, 50, 100, 200].map((g) => (
                <button key={g} type="button" onClick={() => set("goal", g)} className="chip" aria-current={prefs.goal === g || undefined}>
                  {g === 0 ? "Yok" : g}
                </button>
              ))}
              <input
                type="number"
                min={0}
                max={5000}
                value={prefs.goal || ""}
                onChange={(e) => set("goal", Math.min(5000, Math.max(0, Math.round(Number(e.target.value) || 0))))}
                placeholder="Özel"
                aria-label="Özel yıllık hedef"
                className="mag-input w-24"
              />
            </div>
          </section>

          <section>
            <h3 className="cz-h">
              Vitrin <span className="text-xs font-bold text-muted">({prefs.pinned.length}/{MAX_PINNED})</span>
            </h3>
            <p className="mb-2 text-xs text-muted">En sevdiğin serileri rafın en üstünde kapakları önde, spot ışığında sergile.</p>
            <input
              type="search"
              value={pinQ}
              onChange={(e) => setPinQ(e.target.value)}
              placeholder="Serilerinde ara…"
              aria-label="Vitrin için seri ara"
              className="mag-input mb-2 w-full"
            />
            <ul className="max-h-64 space-y-1 overflow-y-auto pr-1">
              {pinList.map((i) => {
                const on = prefs.pinned.includes(i.id);
                const full = !on && prefs.pinned.length >= MAX_PINNED;
                return (
                  <li key={i.id}>
                    <label className={`flex cursor-pointer items-center gap-2.5 border-2 px-2.5 py-1.5 text-sm font-bold ${on ? "border-(--c-accent2) bg-(--mag-yl-bg) text-(--mag-yl-ink)" : "border-(--c-line)"} ${full ? "opacity-45" : ""}`}>
                      <input type="checkbox" checked={on} disabled={full} onChange={() => togglePin(i.id)} className="size-4 accent-(--c-accent)" />
                      <span className="min-w-0 flex-1 truncate">{i.title}</span>
                      <span className="text-[11px] text-muted">{i.volumes} cilt</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>

        <footer className="flex items-center gap-2 border-t-[3px] border-(--glass-border) px-5 py-3.5">
          {msg && <p className="mr-auto text-xs font-bold text-accent2" role="status">{msg}</p>}
          <button type="button" onClick={onCancel} className="glass-btn ml-auto text-sm">
            Vazgeç
          </button>
          <button type="button" onClick={onSave} disabled={saving} className="btn-primary text-sm">
            {saving ? "Kaydediliyor…" : "Kaydet"}
          </button>
        </footer>
      </aside>
    </div>
  );
}

function Choice<T extends string>({
  label,
  value,
  options,
  onPick,
  grid = false,
}: {
  label: string;
  value: T;
  options: Record<T, string>;
  onPick: (v: T) => void;
  grid?: boolean;
}) {
  return (
    <fieldset>
      <legend className="cz-h">{label}</legend>
      <div className={grid ? "grid grid-cols-2 gap-1.5" : "flex flex-col gap-1.5"}>
        {(Object.keys(options) as T[]).map((k) => (
          <button key={k} type="button" aria-pressed={value === k} onClick={() => onPick(k)} className={`cz-opt ${value === k ? "cz-on" : ""}`}>
            {options[k]}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function Toggle({ on, onToggle, label, hint }: { on: boolean; onToggle: (v: boolean) => void; label: string; hint: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onToggle(!on)} className="flex w-full items-center gap-3 text-left">
      <span className={`cz-switch ${on ? "cz-switch-on" : ""}`} aria-hidden>
        <i />
      </span>
      <span>
        <b className="block text-sm font-extrabold">{label}</b>
        <small className="text-xs text-muted">{hint}</small>
      </span>
    </button>
  );
}
