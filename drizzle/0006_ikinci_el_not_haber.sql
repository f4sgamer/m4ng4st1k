CREATE TABLE "book_notes" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"series_id" integer NOT NULL,
	"paper_tone" text DEFAULT 'cream' NOT NULL,
	"rating" integer,
	"items" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "news_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"summary" text,
	"url" text NOT NULL,
	"source" text NOT NULL,
	"language" text DEFAULT 'tr' NOT NULL,
	"image_url" text,
	"series_id" integer,
	"published_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "news_items_slug_unique" UNIQUE("slug"),
	CONSTRAINT "news_items_url_unique" UNIQUE("url")
);
--> statement-breakpoint
CREATE TABLE "secondhand_listings" (
	"id" serial PRIMARY KEY NOT NULL,
	"platform" text NOT NULL,
	"external_id" text NOT NULL,
	"slug" text NOT NULL,
	"url" text NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"price" integer,
	"city" text,
	"condition" text,
	"image_url" text,
	"series_id" integer,
	"volume_number" integer,
	"match_source" text DEFAULT 'unlisted' NOT NULL,
	"unlisted" boolean DEFAULT true NOT NULL,
	"search_text" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "secondhand_listings_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "book_notes" ADD CONSTRAINT "book_notes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "book_notes" ADD CONSTRAINT "book_notes_series_id_series_id_fk" FOREIGN KEY ("series_id") REFERENCES "public"."series"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "news_items" ADD CONSTRAINT "news_items_series_id_series_id_fk" FOREIGN KEY ("series_id") REFERENCES "public"."series"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "secondhand_listings" ADD CONSTRAINT "secondhand_listings_series_id_series_id_fk" FOREIGN KEY ("series_id") REFERENCES "public"."series"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "book_notes_user_series_uq" ON "book_notes" USING btree ("user_id","series_id");--> statement-breakpoint
CREATE INDEX "news_published_idx" ON "news_items" USING btree ("published_at");--> statement-breakpoint
CREATE INDEX "news_series_idx" ON "news_items" USING btree ("series_id");--> statement-breakpoint
CREATE UNIQUE INDEX "secondhand_platform_ext_uq" ON "secondhand_listings" USING btree ("platform","external_id");--> statement-breakpoint
CREATE INDEX "secondhand_series_idx" ON "secondhand_listings" USING btree ("series_id");--> statement-breakpoint
CREATE INDEX "secondhand_unlisted_idx" ON "secondhand_listings" USING btree ("unlisted","active");