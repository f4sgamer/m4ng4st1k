import { BadgePercent, BookOpen, CircleQuestionMark, Coffee, Compass, LibraryBig, MessageCircle, MessagesSquare, Newspaper, Package, Tv, type LucideIcon } from "lucide-react";

/** Genel odaların simgeleri; anahtarlar ROOMS listesindeki `icon` değerleridir. */
const ROOM: Record<string, LucideIcon> = { kahve: Coffee, pusula: Compass, indirim: BadgePercent, raf: LibraryBig, ekran: Tv };
/** Kapağı olmayan sohbette türe göre simge */
const KIND: Record<string, LucideIcon> = { room: MessagesSquare, release: Package, question: CircleQuestionMark, club: BookOpen, news: Newspaper };

export function RoomIcon({ icon, kind }: { icon?: string | null; kind: string }) {
  const Icon = (icon && ROOM[icon]) || KIND[kind] || MessageCircle;
  return <Icon />;
}
