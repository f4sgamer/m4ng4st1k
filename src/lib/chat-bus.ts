/**
 * Sohbetin canlı yayını (tek süreç, bellekte): kim hangi odada, kim yazıyor, hangi odada değişiklik var.
 * Mesajın kendisi buradan gitmez; tarayıcı "değişti" haberini alınca yalnızca yenileri çeker.
 * Bağlantı koparsa istemci düzenli aralıkla zaten kontrol ettiği için mesaj kaybolmaz.
 */
export type BusEvent = { type: "degisti" } | { type: "yaziyor"; handle: string } | { type: "burada"; n: number; people: string[] };
type Conn = { userId: string | null; handle: string | null; ip: string; send: (e: BusEvent) => void };

const g = globalThis as unknown as { __sohbetOdalari?: Map<string, Set<Conn>> };
const rooms = (g.__sohbetOdalari ??= new Map());

const MAX_TOTAL = 3000;
const MAX_PER_IP = 40;

function emit(key: string, e: BusEvent, except?: string) {
  for (const c of rooms.get(key) ?? []) {
    if (except && c.handle === except) continue;
    try { c.send(e); } catch { /* kopan bağlantı kendi kapanışında temizlenir */ }
  }
}

export function present(key: string): { n: number; people: string[] } {
  const people = new Set<string>();
  let guests = 0;
  for (const c of rooms.get(key) ?? []) {
    if (c.handle) people.add(c.handle);
    else guests++;
  }
  return { n: people.size + guests, people: [...people].slice(0, 60) };
}

const pending = new Map<string, ReturnType<typeof setTimeout>>();
/** Giriş çıkışlar toplu bildirilir; sayfa yenilemede sayı titremez. */
function announce(key: string) {
  if (pending.has(key)) return;
  const t = setTimeout(() => {
    pending.delete(key);
    if (rooms.has(key)) emit(key, { type: "burada", ...present(key) });
  }, 600);
  t.unref?.();
  pending.set(key, t);
}

/** Odaya bağlanır; ayrılma işlevini döner. Sınır aşıldıysa null. */
export function join(key: string, c: Conn): (() => void) | null {
  let total = 0, same = 0;
  for (const set of rooms.values()) for (const x of set) { total++; if (x.ip === c.ip) same++; }
  if (total >= MAX_TOTAL || same >= MAX_PER_IP) return null;
  const set = rooms.get(key) ?? new Set<Conn>();
  rooms.set(key, set);
  set.add(c);
  announce(key);
  return () => {
    if (!set.delete(c)) return;
    if (!set.size && rooms.get(key) === set) rooms.delete(key);
    else announce(key);
  };
}

export const publish = (key: string) => emit(key, { type: "degisti" });
export const typing = (key: string, handle: string) => emit(key, { type: "yaziyor", handle }, handle);
/** Kişi bu odayı şu an ekranında açık tutuyor mu? Açıksa bildirim göndermeye gerek yok. */
export const isHere = (key: string, userId: string) => [...(rooms.get(key) ?? [])].some((c) => c.userId === userId);
