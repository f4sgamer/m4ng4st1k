CREATE TABLE "affiliate_partners" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"homepage" text NOT NULL,
	"search_template" text NOT NULL,
	"tag_param" text,
	"tracking_tag" text,
	"affiliate_template" text,
	"badge" text,
	"direct_link" boolean DEFAULT false NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "affiliate_partners_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "partner_click_events" (
	"id" serial PRIMARY KEY NOT NULL,
	"partner_id" integer NOT NULL,
	"volume_id" integer,
	"series_id" integer,
	"source" text DEFAULT 'volume' NOT NULL,
	"clicked_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "partner_click_events" ADD CONSTRAINT "partner_click_events_partner_id_affiliate_partners_id_fk" FOREIGN KEY ("partner_id") REFERENCES "public"."affiliate_partners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "partner_click_events" ADD CONSTRAINT "partner_click_events_volume_id_volumes_id_fk" FOREIGN KEY ("volume_id") REFERENCES "public"."volumes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "partner_click_events" ADD CONSTRAINT "partner_click_events_series_id_series_id_fk" FOREIGN KEY ("series_id") REFERENCES "public"."series"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "partner_click_events_partner_idx" ON "partner_click_events" USING btree ("partner_id","clicked_at");--> statement-breakpoint
INSERT INTO "affiliate_partners" ("slug", "name", "homepage", "search_template", "tag_param", "badge", "direct_link", "active", "sort_order") VALUES
	('amazon-tr', 'Amazon.com.tr', 'https://www.amazon.com.tr/', 'https://www.amazon.com.tr/s?k={query}&i=stripbooks', 'tag', 'Prime · Güncel fiyatı gör', true, true, 1),
	('trendyol', 'Trendyol', 'https://www.trendyol.com/', 'https://www.trendyol.com/sr?q={query}', NULL, 'Satıcı tekliflerini gör', false, true, 2),
	('hepsiburada', 'Hepsiburada', 'https://www.hepsiburada.com/', 'https://www.hepsiburada.com/ara?q={query}', NULL, 'Hızlı kargo · Teklifleri gör', false, true, 3)
ON CONFLICT ("slug") DO NOTHING;