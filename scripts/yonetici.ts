/** Var olan bir hesabı yönetici yapar: tsx scripts/yonetici.ts e-posta */
import { eq } from "drizzle-orm";
import { getHandle } from "../src/db/client";
import { users } from "../src/db/schema";

async function main() {
  const h = await getHandle();
  const email = process.argv[2]?.trim().toLowerCase();
  const [u] = email ? await h.db.update(users).set({ role: "admin" }).where(eq(users.email, email)).returning({ id: users.id }) : [];
  console.log(u ? "Hesap artık yönetici." : "Bu e-posta ile hesap yok. Önce siteden hesap aç.");
  await h.close();
  process.exit(u ? 0 : 1);
}
main();
