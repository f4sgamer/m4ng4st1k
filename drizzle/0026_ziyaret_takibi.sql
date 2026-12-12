-- Anonim sayfa görüntüleme takibi (çerez ve IP saklanmaz; ziyaretçi kimliği günlük değişen tek yönlü özettir).
CREATE TABLE IF NOT EXISTS "page_views" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"path" text NOT NULL,
	"referrer" text,
	"visitor" text NOT NULL,
	"device" text NOT NULL DEFAULT 'desktop',
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "page_views_created_idx" ON "page_views" ("created_at");
