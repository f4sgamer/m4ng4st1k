import { sql } from "drizzle-orm";
import { rows } from "@/db/client";

export const CONTACT_TOPICS = {
  hata: "Hatalı fiyat veya bilgi",
  telif: "Telif ve içerik kaldırma",
  kvkk: "Kişisel veriler (KVKK)",
  isbirligi: "İş birliği ve reklam",
  diger: "Diğer",
} as const;
export type ContactTopic = keyof typeof CONTACT_TOPICS;
export const isContactTopic = (v: string): v is ContactTopic => Object.hasOwn(CONTACT_TOPICS, v);

export type ContactMessage = { id: number; topic: string; name: string; email: string; body: string; handled: boolean; at: string };
export const listContactMessages = () => rows<ContactMessage>(sql`
  SELECT id, topic, name, email, body, handled_at IS NOT NULL AS handled,
         to_char(created_at AT TIME ZONE 'Europe/Istanbul', 'DD.MM.YYYY HH24:MI') AS at
  FROM contact_messages ORDER BY handled_at IS NOT NULL, id DESC LIMIT 200`);
