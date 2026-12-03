CREATE TABLE "ad_settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"adsense_client" text,
	"slot_home" text,
	"slot_news" text,
	"slot_catalog" text,
	"ads_txt_extra" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
INSERT INTO "ad_settings" ("id", "enabled") VALUES (1, false) ON CONFLICT ("id") DO NOTHING;--> statement-breakpoint
UPDATE "affiliate_partners" SET "active" = false WHERE "slug" IN ('trendyol', 'hepsiburada') AND "tracking_tag" IS NULL AND "affiliate_template" IS NULL;
