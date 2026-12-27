CREATE TABLE IF NOT EXISTS "community_bot_settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"daily_message_cap" integer DEFAULT 40 NOT NULL,
	"daily_thread_cap" integer DEFAULT 2 NOT NULL,
	"bootstrapped_at" timestamp with time zone,
	"last_run_at" timestamp with time zone,
	"last_summary" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "community_bot_personas" (
	"user_id" uuid PRIMARY KEY NOT NULL REFERENCES "users"("id") ON DELETE cascade,
	"persona_key" text NOT NULL UNIQUE,
	"last_spoke_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "community_bot_queue" (
	"id" serial PRIMARY KEY NOT NULL,
	"persona_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
	"target_kind" text NOT NULL,
	"target_id" integer NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"reply_to_post_id" integer REFERENCES "posts"("id") ON DELETE set null,
	"media" jsonb,
	"reaction_post_id" integer REFERENCES "posts"("id") ON DELETE cascade,
	"reaction_emoji" text,
	"run_after" timestamp with time zone NOT NULL,
	"sent_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "community_bot_queue_due_idx" ON "community_bot_queue" ("run_after") WHERE "sent_at" IS NULL;
