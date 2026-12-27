ALTER TABLE "wishlist_items" ADD COLUMN IF NOT EXISTS "seen_price" integer;--> statement-breakpoint
ALTER TABLE "wishlist_items" ADD COLUMN IF NOT EXISTS "notified_at" timestamp with time zone;
