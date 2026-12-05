import Link from "next/link";
import { SHOW_SECONDHAND } from "@/lib/config";

const TABS = [
  ["/kitapligim", "Kitaplığım"],
  ["/kitapligim/alarmlar", "Alarmlarım"],
  ["/kitapligim/takip", "Takip Ettiklerim"],
  ...(SHOW_SECONDHAND ? ([["/ikinci-el/panel", "İkinci El Panelim"]] as const) : []),
  ["/hesap", "Profil Ayarları"],
] as const;

export const AccountTabs = ({ at }: { at: string }) => (
  <nav aria-label="Hesabım" className="mag-tabs md:flex-wrap">
    {TABS.map(([h, t]) => (
      <Link key={h} href={h} aria-current={h === at ? "page" : undefined} className={`tab text-xs sm:text-sm ${h === at ? "tab-on" : ""}`}>
        {t}
      </Link>
    ))}
  </nav>
);
