"use client";
import {
  ArrowLeftRight, BarChart3, BookOpen, Building2, CalendarDays, ExternalLink, Handshake, LayoutDashboard, Mail, Menu, MessagesSquare,
  Palette, Search, ShoppingBag, Sparkles, Store, X, type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Result } from "@/app/yonetim/islemler";
import type { AdminCounts } from "@/db/admin";
import { ADMIN_TOAST } from "./AdminForm";
import { ThemeToggle } from "./ThemeToggle";

type Item = { href: string; label: string; icon: LucideIcon; count?: keyof AdminCounts; urgent?: boolean; words?: string };

const GROUPS: { title: string; items: Item[] }[] = [
  { title: "Genel", items: [
    { href: "/yonetim", label: "Genel bakış", icon: LayoutDashboard, words: "durum tarama e-posta" },
    { href: "/yonetim/trafik", label: "Trafik", icon: BarChart3, words: "ziyaretçi istatistik" },
  ] },
  { title: "Katalog", items: [
    { href: "/yonetim/eslesmeler", label: "Eşleşmeler", icon: ArrowLeftRight, count: "matches", words: "bekleyen ürün ai otomasyon" },
    { href: "/yonetim/seriler", label: "Seriler", icon: BookOpen, count: "series", words: "özet raf anime cilt" },
    { href: "/yonetim/yayinevleri", label: "Yayınevleri", icon: Building2 },
    { href: "/yonetim/fuarlar", label: "Fuarlar", icon: CalendarDays, words: "etkinlik takvim" },
  ] },
  { title: "Mağaza ve gelir", items: [
    { href: "/yonetim/magazalar", label: "Mağazalar", icon: Store, count: "stores", urgent: true, words: "kargo sponsorlu" },
    { href: "/yonetim/ortaklik", label: "Ortaklık ve reklam", icon: Handshake, words: "amazon trendyol hepsiburada adsense affiliate asin" },
    { href: "/yonetim/ikinci-el", label: "İkinci el", icon: ShoppingBag, count: "market", urgent: true, words: "sipariş kupon bakiye ilan" },
  ] },
  { title: "Üyeler", items: [
    { href: "/yonetim/topluluk", label: "Topluluk", icon: MessagesSquare, count: "community", urgent: true, words: "şikâyet moderasyon bot sohbet başlık" },
    { href: "/yonetim/mesajlar", label: "Mesajlar", icon: Mail, count: "messages", urgent: true, words: "iletişim" },
  ] },
  { title: "Site ayarları", items: [
    { href: "/yonetim/tema", label: "Mevsim teması", icon: Palette, words: "süs kar" },
    { href: "/yonetim/asistan", label: "Öneri asistanı", icon: Sparkles, words: "ai api anahtarı model" },
  ] },
];
const ITEMS = GROUPS.flatMap((g) => g.items);
const lower = (v: string) => v.toLocaleLowerCase("tr");

export function AdminShell({ counts, children }: { counts: AdminCounts; children: React.ReactNode }) {
  const pathname = usePathname();
  const [menu, setMenu] = useState(false);
  const palette = useRef<HTMLDialogElement>(null);
  const isOn = (href: string) => (href === "/yonetim" ? pathname === href : pathname.startsWith(href));
  const here = ITEMS.find((i) => isOn(i.href)) ?? ITEMS[0];

  useEffect(() => setMenu(false), [pathname]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (!palette.current?.open) palette.current?.showModal();
      }
      if (e.key === "Escape") setMenu(false);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="yp">
      <aside className="yp-side" data-open={menu} id="yonetim-menu">
        <Link href="/yonetim" className="yp-brand">Mangastik <small>Yönetim</small></Link>
        <nav aria-label="Yönetim">
          {GROUPS.map((g) => (
            <div key={g.title}>
              <p className="yp-group">{g.title}</p>
              {g.items.map((i) => (
                <Link key={i.href} href={i.href} className="yp-link" aria-current={isOn(i.href) ? "page" : undefined}>
                  <i.icon aria-hidden /> {i.label}
                  {i.count && counts[i.count] > 0 && <span className={`yp-n ${i.urgent ? "yp-n-urgent" : ""}`}>{counts[i.count]}</span>}
                </Link>
              ))}
            </div>
          ))}
        </nav>
      </aside>
      <div className="yp-veil" onClick={() => setMenu(false)} />

      <div className="yp-main">
        <header className="yp-top">
          <button type="button" className="glass-btn yp-burger" aria-label="Menü" aria-expanded={menu} aria-controls="yonetim-menu" onClick={() => setMenu(true)}><Menu aria-hidden /></button>
          <h1>{here.label}</h1>
          <button type="button" className="yp-find" aria-label="Hızlı geçiş ve arama" onClick={() => palette.current?.showModal()}>
            <Search aria-hidden /> <span>Sayfa, seri veya ürün ara</span> <kbd>Ctrl K</kbd>
          </button>
          <ThemeToggle onCover={false} />
          <Link href="/" className="glass-btn" aria-label="Siteyi aç"><ExternalLink aria-hidden /><span className="hidden sm:inline">Siteyi aç</span></Link>
        </header>
        <main className="yp-body">{children}</main>
      </div>

      <QuickJump dialog={palette} />
      <Toasts />
    </div>
  );
}

/** Ctrl+K: sayfalara geçiş; yazılan metinle seri ve bekleyen ürün araması. */
function QuickJump({ dialog }: { dialog: React.RefObject<HTMLDialogElement | null> }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [at, setAt] = useState(0);
  const text = q.trim();
  const hits: { href: string; label: string; icon: LucideIcon }[] = ITEMS.filter((i) => lower(`${i.label} ${i.words ?? ""}`).includes(lower(text)));
  if (text.length > 1) {
    const e = encodeURIComponent(text);
    hits.push(
      { href: `/yonetim/seriler?q=${e}`, label: `Serilerde ara: ${text}`, icon: BookOpen },
      { href: `/yonetim/eslesmeler?q=${e}`, label: `Bekleyen ürünlerde ara: ${text}`, icon: ArrowLeftRight },
    );
  }
  const go = (href: string) => { dialog.current?.close(); router.push(href); };

  return (
    <dialog ref={dialog} className="yp-palette" aria-label="Hızlı geçiş" onClose={() => { setQ(""); setAt(0); }} onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}>
      <input
        autoFocus
        value={q}
        placeholder="Sayfa adı, seri veya ürün yaz"
        aria-label="Sayfa adı, seri veya ürün"
        onChange={(e) => { setQ(e.target.value); setAt(0); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setAt((n) => Math.min(hits.length - 1, n + 1)); }
          if (e.key === "ArrowUp") { e.preventDefault(); setAt((n) => Math.max(0, n - 1)); }
          if (e.key === "Enter" && !e.nativeEvent.isComposing && hits[at]) go(hits[at].href);
        }}
      />
      <ul>
        {hits.map((h, i) => (
          <li key={h.href}>
            <button type="button" className="yp-link" data-on={i === at} onMouseMove={() => setAt(i)} onClick={() => go(h.href)}><h.icon aria-hidden /> <span className="truncate">{h.label}</span></button>
          </li>
        ))}
        {!hits.length && <li className="p-3 text-muted">Sonuç yok.</li>}
      </ul>
    </dialog>
  );
}

function Toasts() {
  const [list, setList] = useState<(Result & { id: number })[]>([]);
  useEffect(() => {
    let id = 0;
    const on = (e: Event) => {
      const t = { ...(e as CustomEvent<Result>).detail, id: ++id };
      setList((l) => [...l.slice(-3), t]);
      setTimeout(() => setList((l) => l.filter((x) => x.id !== t.id)), t.error ? 9000 : 5000);
    };
    addEventListener(ADMIN_TOAST, on);
    return () => removeEventListener(ADMIN_TOAST, on);
  }, []);
  return (
    <div className="yp-toasts" role="status">
      {list.map((t) => <p key={t.id} data-error={Boolean(t.error)}>{t.error ?? t.ok}</p>)}
    </div>
  );
}

/** Düzenleme formlarını listeden ayıran yan çekmece. İçerik yalnızca açıkken çizilir. */
export function AdminDrawer({ label, title, primary, children }: { label: string; title: string; primary?: boolean; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open || !ref.current || ref.current.open) return;
    ref.current.showModal();
    if (matchMedia("(pointer: fine)").matches) ref.current.querySelector<HTMLElement>(".adm-in")?.focus();
  }, [open]);
  return (
    <>
      <button type="button" className={primary ? "btn-primary" : "glass-btn"} onClick={() => setOpen(true)}>{label}</button>
      {open && (
        <dialog ref={ref} className="yp-drawer" aria-label={title} onClose={() => setOpen(false)} onMouseDown={(e) => e.target === e.currentTarget && e.currentTarget.close()}>
          <header>
            <h2>{title}</h2>
            <button type="button" className="glass-btn" aria-label="Kapat" onClick={() => ref.current?.close()}><X aria-hidden /></button>
          </header>
          <div>{children}</div>
        </dialog>
      )}
    </>
  );
}

/** Aynı sayfadaki satırları yazdıkça süzer. Satırlar data-ara taşır. */
export function AdminRowFilter({ target, placeholder }: { target: string; placeholder: string }) {
  return (
    <input
      type="search"
      className="adm-in w-full sm:w-64"
      placeholder={placeholder}
      aria-label={placeholder}
      onChange={(e) => {
        const q = lower(e.target.value.trim());
        document.querySelectorAll<HTMLElement>(`#${target} [data-ara]`).forEach((el) => { el.hidden = !lower(el.dataset.ara ?? "").includes(q); });
      }}
    />
  );
}
