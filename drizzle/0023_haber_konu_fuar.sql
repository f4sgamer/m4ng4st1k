-- Haber konusu: "fuar" = anime/manga fuarı, festival, cosplay ve hayran buluşması haberleri.
-- Mevcut haberler bir sonraki haber taramasında yeniden sınıflandırılır.
ALTER TABLE "news_items" ADD COLUMN IF NOT EXISTS "topic" text;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "news_topic_idx" ON "news_items" ("topic", "published_at");
