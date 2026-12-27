import { eq, sql } from "drizzle-orm";
import { getDb, rowsOn } from "@/db/client";
import * as s from "@/db/schema";

/**
 * Hesabı ve bağlı verileri tek işlemde siler; engel varsa kullanıcıya gösterilecek metni döner.
 * Açık siparişi olan hesap silinmez: karşı tarafın siparişi ve anlaşmazlık kaydı da yok olurdu.
 */
export async function deleteUserData(userId: string, email: string): Promise<string | null> {
  return (await getDb()).transaction(async (tx) => {
    // Kullanıcı satırı kilitliyken bu hesaba yeni sipariş yazılamaz.
    await rowsOn(tx, sql`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`);
    const open = await rowsOn(tx, sql`
      SELECT 1 FROM market_orders WHERE (buyer_id = ${userId} OR seller_id = ${userId}) AND status IN ('awaiting_shipment','shipped','disputed') LIMIT 1`);
    if (open.length) return "Açık bir ikinci el siparişin var. Hesabını silmeden önce siparişi tamamla veya iptal et.";
    await tx.delete(s.mailOutbox).where(eq(s.mailOutbox.recipient, email));
    await tx.update(s.matchCandidates).set({ reviewedBy: null }).where(eq(s.matchCandidates.reviewedBy, userId));
    // Sipariş, ilanının silinmesini engeller (restrict); kapanmış siparişler ilanlardan önce silinir.
    await rowsOn(tx, sql`DELETE FROM market_orders WHERE buyer_id = ${userId} OR seller_id = ${userId} RETURNING id`);
    await tx.delete(s.users).where(eq(s.users.id, userId));
    return null;
  });
}
