"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  ["/yonetim", "Durum"],
  ["/yonetim/trafik", "Trafik"],
  ["/yonetim/asistan", "AI Asistan"],
  ["/yonetim/ortaklik", "Ortaklık"],
  ["/yonetim/magazalar", "Mağazalar"],
  ["/yonetim/eslesmeler", "Eşleşmeler"],
  ["/yonetim/yayinevleri", "Yayınevleri"],
  ["/yonetim/seriler", "Seriler"],
  ["/yonetim/ikinci-el", "İkinci El"],
  ["/yonetim/topluluk", "Topluluk"],
  ["/yonetim/fuarlar", "Fuarlar"],
  ["/yonetim/tema", "Tema"],
  ["/yonetim/mesajlar", "Mesajlar"],
] as const;

export function AdminNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Yönetim" className="mag-tabs md:flex-wrap">
      {TABS.map(([href, label]) => {
        const active = href === "/yonetim" ? pathname === href : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`tab text-xs sm:text-sm ${active ? "tab-on" : ""}`}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
