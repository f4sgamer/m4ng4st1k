CREATE TABLE "ai_match_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"listing_id" integer NOT NULL,
	"volume_id" integer,
	"series_id" integer,
	"action" text NOT NULL,
	"engine" text NOT NULL,
	"confidence" real DEFAULT 0 NOT NULL,
	"reason" text NOT NULL,
	"created_new_series" boolean DEFAULT false NOT NULL,
	"created_new_volume" boolean DEFAULT false NOT NULL,
	"undone_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ai_settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"auto_enabled" boolean DEFAULT true NOT NULL,
	"auto_create_pages" boolean DEFAULT true NOT NULL,
	"auto_reject_non_manga" boolean DEFAULT true NOT NULL,
	"provider" text DEFAULT 'auto' NOT NULL,
	"model" text,
	"api_key" text,
	"api_base_url" text,
	"min_confidence" real DEFAULT 0.78 NOT NULL,
	"batch_limit" integer DEFAULT 50 NOT NULL,
	"last_run_at" timestamp with time zone,
	"last_run_summary" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ai_match_logs" ADD CONSTRAINT "ai_match_logs_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_match_logs" ADD CONSTRAINT "ai_match_logs_volume_id_volumes_id_fk" FOREIGN KEY ("volume_id") REFERENCES "public"."volumes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_match_logs" ADD CONSTRAINT "ai_match_logs_series_id_series_id_fk" FOREIGN KEY ("series_id") REFERENCES "public"."series"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ai_match_logs_listing_idx" ON "ai_match_logs" USING btree ("listing_id");--> statement-breakpoint
CREATE INDEX "ai_match_logs_created_idx" ON "ai_match_logs" USING btree ("created_at");--> statement-breakpoint
INSERT INTO "ai_settings" ("id", "auto_enabled", "auto_create_pages", "auto_reject_non_manga", "provider") VALUES (1, true, true, true, 'auto') ON CONFLICT ("id") DO NOTHING;