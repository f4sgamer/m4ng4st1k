-- Canlı sohbet: genel odalar, alıntı, tepki, görsel/GIF/çıkartma, okunma takibi.
ALTER TABLE "threads" ALTER COLUMN "series_id" DROP NOT NULL;
--> statement-breakpoint
ALTER TABLE "threads" ADD COLUMN IF NOT EXISTS "room_key" text;
--> statement-breakpoint
ALTER TABLE "threads" ADD COLUMN IF NOT EXISTS "icon" text;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "threads_room_key_uq" ON "threads" ("room_key");
--> statement-breakpoint
ALTER TABLE "posts" ADD COLUMN IF NOT EXISTS "reply_to" integer REFERENCES "posts"("id") ON DELETE SET NULL;
--> statement-breakpoint
ALTER TABLE "posts" ADD COLUMN IF NOT EXISTS "media" jsonb;
--> statement-breakpoint
ALTER TABLE "posts" ADD COLUMN IF NOT EXISTS "edited_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "posts" ADD COLUMN IF NOT EXISTS "deleted_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "posts" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "posts_thread_upd_idx" ON "posts" ("thread_id", "updated_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "posts_news_upd_idx" ON "posts" ("news_id", "updated_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "posts_reply_idx" ON "posts" ("reply_to");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "post_reactions" (
	"post_id" integer NOT NULL REFERENCES "posts"("id") ON DELETE CASCADE,
	"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
	"emoji" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "post_reactions_pk" PRIMARY KEY("post_id", "user_id", "emoji")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "thread_reads" (
	"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
	"thread_id" integer NOT NULL REFERENCES "threads"("id") ON DELETE CASCADE,
	"last_post_id" integer DEFAULT 0 NOT NULL,
	"muted" boolean DEFAULT false NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "thread_reads_pk" PRIMARY KEY("user_id", "thread_id")
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "thread_reads_thread_idx" ON "thread_reads" ("thread_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "chat_uploads" (
	"name" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
	"post_id" integer REFERENCES "posts"("id") ON DELETE SET NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "chat_uploads_post_idx" ON "chat_uploads" ("post_id");
