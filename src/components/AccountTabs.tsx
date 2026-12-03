import Link from "next/link";

const TABS = [["/kitapligim", "Kitaplığım"], ["/kitapligim/alarmlar", "Fiyat alarmlarım"], ["/hesap", "Hesap"]] as const;
export const AccountTabs = ({ at }: { at: string }) => (
  <nav aria-label="Hesap" className="mb-6 flex gap-x-6 border-b border-line">
    {TABS.map(([h, t]) => <Link key={h} href={h} aria-current={h === at ? "page" : undefined} className={`tab ${h === at ? "tab-on" : ""}`}>{t}</Link>)}
  </nav>
);
