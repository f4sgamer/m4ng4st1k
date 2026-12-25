import {
  Award, BookHeart, BookMarked, BookOpenCheck, Castle, Compass, Crown, Flame, FolderKanban, Handshake, Hash, Heart, Library, LibraryBig, MessagesSquare, NotebookPen,
  Printer, SearchCheck, Sprout, Star, Store, Tags, Trophy, type LucideIcon,
} from "lucide-react";

/** Rozet kimliği → çizgi ikon (rozet tanımları: src/lib/shelf-badges.ts) */
const ICONS: Record<string, LucideIcon> = {
  "ilk-cilt": BookHeart, "on-cilt": Library, "elli-cilt": BookMarked, "yuz-cilt": Hash, ikiyuzelli: Castle, "bes-seri": LibraryBig, "yirmi-seri": FolderKanban,
  "tam-seri": Crown, "bes-tam": Trophy, okur: BookOpenCheck, not: NotebookPen, elestirmen: Star, tur: Compass, yayinevi: Tags, vitrin: Store, takipci: Heart,
  "ilk-inceleme": SearchCheck, "baski-uzmani": Printer, "cok-yardimci": Handshake, sohbet: MessagesSquare, kurucu: Sprout, populer: Flame,
};

export function BadgeIcon({ id }: { id: string }) {
  const Icon = ICONS[id] ?? Award;
  return <Icon />;
}
