import { ChatShell } from "@/components/chat/ChatShell";
import { currentUser } from "@/lib/auth";
import { roomList } from "@/lib/chat";

export const dynamic = "force-dynamic";

/** Sohbet ekranı: oda listesi yerinde kalır, odalar arasında geçince yalnızca sağ taraf değişir. */
export default async function ChatLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  const rooms = await roomList(user?.id ?? null);
  // eslint-disable-next-line react-hooks/purity
  return <ChatShell initial={rooms} now={Date.now()} loggedIn={Boolean(user)}>{children}</ChatShell>;
}
