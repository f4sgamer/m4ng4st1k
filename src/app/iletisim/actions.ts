"use server";
import { sql } from "drizzle-orm";
import { getDb, rows } from "@/db/client";
import * as s from "@/db/schema";
import { allow, cleanEmail, clientIp } from "@/lib/auth";
import { CONTACT_TOPICS, isContactTopic } from "@/lib/contact";
import { notifyMany } from "@/lib/notify";

export type ContactState = { error?: string; ok?: string };
const str = (f: FormData, k: string) => { const v = f.get(k); return typeof v === "string" ? v.trim() : ""; };

export async function sendContact(_: ContactState, f: FormData): Promise<ContactState> {
  const ok = { ok: "Mesajın ulaştı. Yanıt gerekiyorsa yazdığın e-posta adresinden döneceğiz." };
  if (str(f, "website")) return ok; // Görünmeyen alanı yalnızca otomatik doldurucular doldurur.
  const topic = str(f, "konu"), name = str(f, "ad"), email = cleanEmail(f.get("email")), body = str(f, "mesaj");
  if (!isContactTopic(topic)) return { error: "Bir konu seç." };
  if (name.length < 2 || name.length > 80) return { error: "Adını yaz (2–80 karakter)." };
  if (!email) return { error: "Geçerli bir e-posta adresi yaz." };
  if (body.length < 10 || body.length > 4000) return { error: "Mesajın 10 ile 4.000 karakter arasında olmalı." };
  if (!allow(`iletisim:${await clientIp()}`, 5, 60) || !allow("iletisim:toplam", 200, 60)) return { error: "Kısa sürede çok fazla mesaj gönderildi. Bir saat sonra tekrar dene." };
  await rows(sql`DELETE FROM contact_messages WHERE created_at < now() - interval '1 year'`);
  await (await getDb()).insert(s.contactMessages).values({ topic, name, email, body });
  const admins = await rows<{ id: string }>(sql`SELECT id FROM users WHERE role = 'admin'`);
  await notifyMany(admins.map((a) => a.id), "moderation", `Yeni iletişim mesajı: ${CONTACT_TOPICS[topic]}`, "/yonetim/mesajlar");
  return ok;
}
