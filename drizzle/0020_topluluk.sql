-- Topluluk: cilt incelemeleri, faydalı oyları, seri tartışmaları, yorumlar, site bildirimleri, şikâyetler.
CREATE TABLE IF NOT EXISTS "volume_reviews" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
	"volume_id" integer NOT NULL REFERENCES "volumes"("id") ON DELETE cascade,
	"r_translation" integer,
	"r_print" integer,
	"r_cover" integer,
	"r_value" integer,
	"body" text,
	"spoiler_up_to" integer,
	"hidden" boolean DEFAULT false NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "volume_reviews_user_volume_uq" ON "volume_reviews" USING btree ("user_id","volume_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "volume_reviews_volume_idx" ON "volume_reviews" USING btree ("volume_id","created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "volume_reviews_created_idx" ON "volume_reviews" USING btree ("created_at");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "review_votes" (
	"review_id" integer NOT NULL REFERENCES "volume_reviews"("id") ON DELETE cascade,
	"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "review_votes_review_id_user_id_pk" PRIMARY KEY("review_id","user_id")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "threads" (
	"id" serial PRIMARY KEY NOT NULL,
	"series_id" integer NOT NULL REFERENCES "series"("id") ON DELETE cascade,
	"volume_id" integer REFERENCES "volumes"("id") ON DELETE cascade,
	"user_id" uuid REFERENCES "users"("id") ON DELETE set null,
	"kind" text DEFAULT 'discussion' NOT NULL,
	"title" text NOT NULL,
	"body" text,
	"spoiler_up_to" integer,
	"pinned" boolean DEFAULT false NOT NULL,
	"locked" boolean DEFAULT false NOT NULL,
	"hidden" boolean DEFAULT false NOT NULL,
	"post_count" integer DEFAULT 0 NOT NULL,
	"last_post_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "threads_series_idx" ON "threads" USING btree ("series_id","last_post_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "threads_last_idx" ON "threads" USING btree ("last_post_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "threads_volume_idx" ON "threads" USING btree ("volume_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "threads_release_uq" ON "threads" USING btree ("volume_id") WHERE kind = 'release';--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "posts" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
	"thread_id" integer REFERENCES "threads"("id") ON DELETE cascade,
	"news_id" integer REFERENCES "news_items"("id") ON DELETE cascade,
	"review_id" integer REFERENCES "volume_reviews"("id") ON DELETE cascade,
	"body" text NOT NULL,
	"spoiler_up_to" integer,
	"hidden" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "posts_one_target" CHECK (num_nonnulls(thread_id, news_id, review_id) = 1)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "posts_thread_idx" ON "posts" USING btree ("thread_id","created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "posts_news_idx" ON "posts" USING btree ("news_id","created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "posts_review_idx" ON "posts" USING btree ("review_id","created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "posts_user_idx" ON "posts" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "notifications" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
	"actor_id" uuid REFERENCES "users"("id") ON DELETE set null,
	"kind" text NOT NULL,
	"text" text NOT NULL,
	"href" text,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "notifications_user_idx" ON "notifications" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "content_reports" (
	"id" serial PRIMARY KEY NOT NULL,
	"reporter_id" uuid REFERENCES "users"("id") ON DELETE set null,
	"target_kind" text NOT NULL,
	"target_id" integer NOT NULL,
	"reason" text NOT NULL,
	"details" text,
	"status" text DEFAULT 'open' NOT NULL,
	"handled_by" uuid REFERENCES "users"("id") ON DELETE set null,
	"handled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "content_reports_uq" ON "content_reports" USING btree ("reporter_id","target_kind","target_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "content_reports_status_idx" ON "content_reports" USING btree ("status","created_at");
