import { fold } from "@/lib/text";
import { contains, isBoxSet, parseBoxSet, parseTitle, resolveKnownSeries, seriesKey, similarity } from "./parse";

export type CatSeries = { id: number; title: string; aliases: string[]; publisherId: number; author: string | null };
export type CatVolume = { id: number; seriesId: number; number: number; isbn: string | null; isSet?: boolean; label?: string | null };
export type MatchInput = { storeId: number; title: string; author: string | null; publisherId: number; isbn: string | null; catalogOnly?: boolean };

export type Decision =
  | { kind: "volume"; volumeId: number; score: number; reason: string }
  | { kind: "newVolume"; seriesId: number; number: number; label: string | null; score: number; reason: string; isSet?: boolean }
  | { kind: "newSeries"; title: string; aliases: string[]; number: number; label: string | null; isSet?: boolean }
  | { kind: "pending"; candidates: { volumeId: number; score: number }[]; reason: string };

const VARIANT = /\b(somizli|sert kapak|bez ciltli|bez cilt|bez baski|ciltli|kuse|kapak|ozel baski|ozel edisyon|limited|varyant|variant|deluxe|koleksiyon|renkli)\b/;
const AUTO = 0.92;
const REVIEW = 0.75;

/** ISBN → seri+cilt+yayınevi (birebir) → bulanık. Emin değilse onaya düşürür. */
export class Matcher {
  private byIsbn = new Map<string, number>();
  private vols = new Map<string, number>();
  /** seri|set adı → kutulu set */
  private sets = new Map<string, number>();
  private bySeriesKey = new Map<string, Set<number>>();
  private series = new Map<number, CatSeries>();
  /** seri → o seride ilanı olan mağazalar */
  private stores = new Map<number, Set<number>>();

  addSeries(s: CatSeries) {
    this.series.set(s.id, s);
    for (const n of [s.title, ...s.aliases]) {
      const k = `${s.publisherId}|${seriesKey(n)}`;
      this.bySeriesKey.set(k, (this.bySeriesKey.get(k) ?? new Set()).add(s.id));
    }
  }
  addVolume(v: CatVolume) {
    if (v.isSet) this.sets.set(`${v.seriesId}|${fold(v.label ?? "")}`, v.id);
    else this.vols.set(`${v.seriesId}|${v.number}`, v.id);
    if (v.isbn) this.byIsbn.set(v.isbn, v.id);
  }
  markStore(seriesId: number, storeId: number) {
    this.stores.set(seriesId, (this.stores.get(seriesId) ?? new Set()).add(storeId));
  }
  volumeByIsbn = (isbn: string) => this.byIsbn.get(isbn);

  decide(i: MatchInput): Decision {
    if (i.isbn) {
      const v = this.byIsbn.get(i.isbn);
      if (v) return { kind: "volume", volumeId: v, score: 1, reason: "isbn" };
    }
    if (isBoxSet(i.title)) return this.decideSet(i);
    if (VARIANT.test(fold(i.title))) return { kind: "pending", candidates: [], reason: "özel baskı olabilir" };
    const p = parseTitle(i.title);
    const number = p.number ?? 0;
    const names = [p.series, ...p.aliases];

    const exact = new Set(names.flatMap((n) => [...(this.bySeriesKey.get(`${i.publisherId}|${seriesKey(n)}`) ?? [])]));
    if (exact.size === 1) {
      const id = [...exact][0];
      const v = this.vols.get(`${id}|${number}`);
      if (v) return { kind: "volume", volumeId: v, score: 0.98, reason: "seri+cilt+yayınevi" };
      if (p.number !== null) return { kind: "newVolume", seriesId: id, number, label: p.label, score: 0.98, reason: "seri+yayınevi" };
      return { kind: "pending", candidates: [], reason: "cilt numarası yok" };
    }
    if (exact.size > 1) return { kind: "pending", candidates: this.cands([...exact].map((id) => [id, 0.9]), number), reason: "birden çok seri" };

    if (p.number === null) {
      const known = resolveKnownSeries(i.title, [...this.series.values()].filter((x) => x.publisherId === i.publisherId));
      if (known) {
        const v = this.vols.get(`${known.series.id}|${known.number ?? 0}`);
        if (v) return { kind: "volume", volumeId: v, score: 0.95, reason: "seri+cilt (ek açıklamalı başlık)" };
        if (known.number) return { kind: "newVolume", seriesId: known.series.id, number: known.number, label: null, score: 0.95, reason: "seri+cilt (ek açıklamalı başlık)" };
      }
    }

    const near: [number, number][] = [];
    for (const s of this.series.values()) {
      if (s.publisherId !== i.publisherId) continue;
      const pool = [s.title, ...s.aliases];
      let score = Math.max(...pool.flatMap((a) => names.map((b) => similarity(a, b))));
      if (score < REVIEW && pool.some((a) => names.some((b) => contains(a, b)))) score = REVIEW;
      if (score >= REVIEW) near.push([s.id, score]);
    }
    near.sort((a, b) => b[1] - a[1]);
    const top = near[0];
    if (top) {
      const s = this.series.get(top[0])!;
      const sameAuthor = !!i.author && !!s.author && similarity(i.author, s.author) > 0.8;
      if (top[1] >= AUTO && sameAuthor && (near[1]?.[1] ?? 0) < AUTO && p.number !== null) {
        const v = this.vols.get(`${s.id}|${number}`);
        return v ? { kind: "volume", volumeId: v, score: top[1], reason: "bulanık+yazar" }
          : { kind: "newVolume", seriesId: s.id, number, label: p.label, score: top[1], reason: "bulanık+yazar" };
      }
      // Aynı mağaza iki seriyi ayrı adlarla satıyorsa bunlar büyük olasılıkla ayrı serilerdir.
      const foreign = near.filter(([id]) => !this.stores.get(id)?.has(i.storeId));
      if (foreign.length || p.number === null) return { kind: "pending", candidates: this.cands(near.slice(0, 3), number), reason: "benzer seri adı" };
    }
    if (i.catalogOnly) return { kind: "pending", candidates: [], reason: "katalogda seri yok" };
    if (fold(p.series).length < 2) return { kind: "pending", candidates: [], reason: "başlık çözülemedi" };
    return { kind: "newSeries", title: p.series, aliases: p.aliases, number, label: p.label };
  }

  /** Kutulu set: seri adı + set adı birebir aynıysa aynı ürün; yoksa serinin yeni seti. */
  private decideSet(i: MatchInput): Decision {
    const b = parseBoxSet(i.title);
    const names = b.series.split(/\s+\/\s+/).filter(Boolean);
    const exact = new Set(names.flatMap((n) => [...(this.bySeriesKey.get(`${i.publisherId}|${seriesKey(n)}`) ?? [])]));
    let id: number | undefined, score = 0.98;
    if (exact.size === 1) id = [...exact][0];
    else if (exact.size > 1) return { kind: "pending", candidates: [], reason: "birden çok seri (kutu set)" };
    else {
      const near: [number, number][] = [];
      for (const s of this.series.values()) {
        if (s.publisherId !== i.publisherId) continue;
        const sc = Math.max(...[s.title, ...s.aliases].flatMap((a) => names.map((n) => similarity(a, n))));
        if (sc >= REVIEW) near.push([s.id, sc]);
      }
      near.sort((a, b) => b[1] - a[1]);
      if (near.length) {
        const s = this.series.get(near[0][0])!;
        const sameAuthor = !!i.author && !!s.author && similarity(i.author, s.author) > 0.8;
        if (near[0][1] < AUTO || !sameAuthor || (near[1]?.[1] ?? 0) >= AUTO) return { kind: "pending", candidates: [], reason: "benzer seri adı (kutu set)" };
        [id, score] = near[0];
      }
    }
    if (id !== undefined) {
      const v = this.sets.get(`${id}|${fold(b.label)}`);
      return v ? { kind: "volume", volumeId: v, score, reason: "seri+kutu set" }
        : { kind: "newVolume", seriesId: id, number: b.number, label: b.label, score, reason: "kutu set", isSet: true };
    }
    if (i.catalogOnly) return { kind: "pending", candidates: [], reason: "katalogda seri yok" };
    if (fold(b.series).length < 2) return { kind: "pending", candidates: [], reason: "başlık çözülemedi" };
    return { kind: "newSeries", title: b.series, aliases: names.length > 1 ? names : [], number: b.number, label: b.label, isSet: true };
  }

  private cands(list: [number, number][], number: number) {
    return list.flatMap(([id, score]) => {
      const v = this.vols.get(`${id}|${number}`);
      return v ? [{ volumeId: v, score }] : [];
    });
  }
}
