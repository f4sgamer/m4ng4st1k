import type { Metadata } from "next";
import Link from "next/link";
import { AccountTabs } from "@/components/AccountTabs";
import { Cover } from "@/components/Cover";
import { requireUser } from "@/lib/auth";
import { myShelf } from "@/lib/mine";
import { formatPrice, volumeShort } from "@/lib/text";

export const metadata: Metadata = { title: "Kitaplığım", robots: { index: false } };

export default async function Page() {
  const user = await requireUser("/kitapligim");
  const list = await myShelf(user.id);
  const owned = list.reduce((n, s) => n + s.owned, 0);
  const prices = list.flatMap((s) => s.missing.flatMap((m) => (m.price === null ? [] : [m.price])));
  const missing = prices.length, cost = prices.reduce((a, b) => a + b, 0);
  return (
    <>
      <AccountTabs at="/kitapligim" />
      {!list.length && <p className="text-muted">Kitaplığın boş. <Link href="/manga" className="text-accent underline">Raflardan</Link> bir seri seç, sende olan ciltleri işaretle.</p>}
      {list.length > 0 && <p className="mb-8">{owned} cildin var, {list.length} seri takip ediyorsun.{missing > 0 && <> Stoktaki eksiklerin toplamı <b className="text-price">{formatPrice(cost)}</b>, {missing} cilt.</>}</p>}
      <ul className="space-y-10">
        {list.map((s) => {
          const buy = s.missing.filter((m) => m.price !== null), sum = buy.reduce((n, m) => n + m.price!, 0);
          return (
            <li key={s.id} className="lazy-shelf">
              <div className="mb-3 flex flex-wrap items-baseline gap-x-4 border-b border-line pb-1.5">
                <h2 className="text-xl font-semibold"><Link href={`/seri/${s.slug}`} className="hover:underline">{s.title}</Link></h2>
                <span className="text-sm text-muted">{s.owned} / {s.total} cilt{s.favorite && ", favori"}</span>
                {buy.length > 0 && <span className="text-sm">Eksikler {formatPrice(sum)}{buy.length < s.missing.length && `, ${s.missing.length - buy.length} cilt stokta yok`}</span>}
              </div>
              {s.missing.length ? (
                <ul className="flex gap-3 overflow-x-auto pb-2">
                  {s.missing.map((m) => (
                    <li key={m.slug} className="w-24 shrink-0">
                      <Link href={`/manga/${m.slug}`} prefetch={false} className="group block">
                        <Cover title={s.title} number={m.number} url={m.cover} small sizes="96px" out={m.price === null} />
                        <p className="mt-1.5 text-sm leading-tight group-hover:underline">{volumeShort(m.number, m.label)}</p>
                        {m.price !== null && <p className="text-sm font-semibold text-price">{formatPrice(m.price)}</p>}
                        {m.store && <p className="truncate text-xs text-muted">{m.store}</p>}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-muted">Çıkan bütün ciltler sende.</p>}
            </li>
          );
        })}
      </ul>
    </>
  );
}
