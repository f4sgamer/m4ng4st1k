CREATE TABLE IF NOT EXISTS "assistant_settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"provider" text DEFAULT 'gemini' NOT NULL,
	"api_key" text,
	"model" text,
	"base_url" text,
	"web_search" boolean DEFAULT true NOT NULL,
	"daily_limit_per_ip" integer DEFAULT 30 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
INSERT INTO "assistant_settings" ("id", "enabled", "provider", "web_search", "daily_limit_per_ip") VALUES (1, true, 'gemini', true, 30) ON CONFLICT ("id") DO NOTHING;
