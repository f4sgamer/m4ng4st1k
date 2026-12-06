ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "shelf_prefs" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "shelf_views" integer DEFAULT 0 NOT NULL;
