ALTER TABLE "market_listings" ADD COLUMN IF NOT EXISTS "bumped_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
UPDATE "market_listings" SET "bumped_at" = "created_at";--> statement-breakpoint
ALTER TABLE "market_listings" ADD COLUMN IF NOT EXISTS "expires_at" timestamp with time zone;--> statement-breakpoint
UPDATE "market_listings" SET "expires_at" = greatest("created_at", now()) + interval '60 days' WHERE "expires_at" IS NULL;--> statement-breakpoint
ALTER TABLE "market_listings" ADD COLUMN IF NOT EXISTS "previous_price" integer;--> statement-breakpoint
ALTER TABLE "market_listings" ADD COLUMN IF NOT EXISTS "swap_ok" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "market_listings" ADD COLUMN IF NOT EXISTS "swap_wants" text;--> statement-breakpoint
ALTER TABLE "market_listings" ADD COLUMN IF NOT EXISTS "flagged" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "market_listings_bumped_idx" ON "market_listings" USING btree ("status","bumped_at");--> statement-breakpoint
ALTER TABLE "market_offers" ADD COLUMN IF NOT EXISTS "kind" text DEFAULT 'fiyat' NOT NULL;--> statement-breakpoint
ALTER TABLE "market_offers" ADD COLUMN IF NOT EXISTS "counter_price" integer;--> statement-breakpoint
ALTER TABLE "market_offers" ADD COLUMN IF NOT EXISTS "swap_listing_id" integer REFERENCES "market_listings"("id") ON DELETE set null;--> statement-breakpoint
ALTER TABLE "market_offers" ADD COLUMN IF NOT EXISTS "swap_text" text;--> statement-breakpoint
ALTER TABLE "market_offers" ADD COLUMN IF NOT EXISTS "expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "market_orders" ADD COLUMN IF NOT EXISTS "bundle_listing_ids" integer[] DEFAULT '{}'::int[] NOT NULL;--> statement-breakpoint
ALTER TABLE "market_orders" ADD COLUMN IF NOT EXISTS "bundle_discount" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "market_orders" ADD COLUMN IF NOT EXISTS "coupon_discount" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "market_orders" ADD COLUMN IF NOT EXISTS "shipped_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "market_orders" ADD COLUMN IF NOT EXISTS "completed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "market_orders" ADD COLUMN IF NOT EXISTS "close_note" text;--> statement-breakpoint
ALTER TABLE "market_orders" ADD COLUMN IF NOT EXISTS "dispute_reason" text;--> statement-breakpoint
ALTER TABLE "market_orders" ADD COLUMN IF NOT EXISTS "dispute_details" text;--> statement-breakpoint
ALTER TABLE "market_orders" ADD COLUMN IF NOT EXISTS "dispute_photos" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "market_orders" ADD COLUMN IF NOT EXISTS "dispute_opened_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "market_orders" ADD COLUMN IF NOT EXISTS "seller_response" text;--> statement-breakpoint
ALTER TABLE "market_orders" ADD COLUMN IF NOT EXISTS "resolution" text;--> statement-breakpoint
ALTER TABLE "market_orders" ADD COLUMN IF NOT EXISTS "resolved_at" timestamp with time zone;--> statement-breakpoint
UPDATE "market_orders" SET "completed_at" = "updated_at" WHERE "status" = 'completed' AND "completed_at" IS NULL;--> statement-breakpoint
UPDATE "market_orders" SET "shipped_at" = "updated_at" WHERE "status" IN ('shipped','completed') AND "tracking_code" IS NOT NULL AND "shipped_at" IS NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "market_orders_status_idx" ON "market_orders" USING btree ("status","updated_at");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "market_wallets" (
	"user_id" uuid PRIMARY KEY NOT NULL REFERENCES "users"("id") ON DELETE cascade,
	"balance" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "market_wallets_balance_nonneg" CHECK ("balance" >= 0)
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "market_wallet_tx" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
	"amount" integer NOT NULL,
	"kind" text NOT NULL,
	"note" text,
	"ref_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "market_wallet_tx_user_idx" ON "market_wallet_tx" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "market_wallet_tx_kind_idx" ON "market_wallet_tx" USING btree ("kind","created_at");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "market_topups" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
	"amount" integer NOT NULL,
	"bonus" integer DEFAULT 0 NOT NULL,
	"method" text DEFAULT 'havale' NOT NULL,
	"reference" text NOT NULL UNIQUE,
	"status" text DEFAULT 'pending' NOT NULL,
	"admin_note" text,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "market_topups_status_idx" ON "market_topups" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "market_topups_user_idx" ON "market_topups" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "market_promotions" (
	"id" serial PRIMARY KEY NOT NULL,
	"listing_id" integer NOT NULL REFERENCES "market_listings"("id") ON DELETE cascade,
	"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
	"kind" text NOT NULL,
	"starts_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"price_paid" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "market_promotions_kind_end_idx" ON "market_promotions" USING btree ("kind","ends_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "market_promotions_listing_idx" ON "market_promotions" USING btree ("listing_id","ends_at");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "market_sellers" (
	"user_id" uuid PRIMARY KEY NOT NULL REFERENCES "users"("id") ON DELETE cascade,
	"shop_name" text,
	"shop_bio" text,
	"pro_until" timestamp with time zone,
	"pro_auto_renew" boolean DEFAULT true NOT NULL,
	"pro_plan" text,
	"free_bumps" integer DEFAULT 0 NOT NULL,
	"free_bumps_reset_at" timestamp with time zone,
	"vacation_until" timestamp with time zone,
	"vacation_note" text,
	"bundle_min" integer DEFAULT 0 NOT NULL,
	"bundle_pct" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "market_coupons" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" text NOT NULL UNIQUE,
	"kind" text NOT NULL,
	"value" integer NOT NULL,
	"max_uses" integer DEFAULT 100 NOT NULL,
	"used_count" integer DEFAULT 0 NOT NULL,
	"first_order_only" boolean DEFAULT false NOT NULL,
	"expires_at" timestamp with time zone,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "market_coupon_uses" (
	"coupon_id" integer NOT NULL REFERENCES "market_coupons"("id") ON DELETE cascade,
	"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
	"order_id" integer REFERENCES "market_orders"("id") ON DELETE set null,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "market_coupon_uses_coupon_id_user_id_pk" PRIMARY KEY("coupon_id","user_id")
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "market_threads" (
	"id" serial PRIMARY KEY NOT NULL,
	"listing_id" integer NOT NULL REFERENCES "market_listings"("id") ON DELETE cascade,
	"buyer_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
	"seller_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
	"buyer_unread" integer DEFAULT 0 NOT NULL,
	"seller_unread" integer DEFAULT 0 NOT NULL,
	"last_message_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "market_threads_listing_buyer_uq" ON "market_threads" USING btree ("listing_id","buyer_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "market_threads_buyer_idx" ON "market_threads" USING btree ("buyer_id","last_message_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "market_threads_seller_idx" ON "market_threads" USING btree ("seller_id","last_message_at");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "market_messages" (
	"id" serial PRIMARY KEY NOT NULL,
	"thread_id" integer NOT NULL REFERENCES "market_threads"("id") ON DELETE cascade,
	"sender_id" uuid REFERENCES "users"("id") ON DELETE set null,
	"body" text NOT NULL,
	"masked" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "market_messages_thread_idx" ON "market_messages" USING btree ("thread_id","created_at");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "market_favorites" (
	"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
	"listing_id" integer NOT NULL REFERENCES "market_listings"("id") ON DELETE cascade,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "market_favorites_user_id_listing_id_pk" PRIMARY KEY("user_id","listing_id")
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "market_favorites_listing_idx" ON "market_favorites" USING btree ("listing_id");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "market_saved_searches" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
	"q" text,
	"series_id" integer REFERENCES "series"("id") ON DELETE cascade,
	"volume_id" integer REFERENCES "volumes"("id") ON DELETE cascade,
	"max_price" integer,
	"city" text,
	"active" boolean DEFAULT true NOT NULL,
	"last_notified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "market_saved_searches_series_idx" ON "market_saved_searches" USING btree ("series_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "market_saved_searches_user_idx" ON "market_saved_searches" USING btree ("user_id");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "market_seller_follows" (
	"follower_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
	"seller_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "market_seller_follows_follower_id_seller_id_pk" PRIMARY KEY("follower_id","seller_id")
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "market_seller_follows_seller_idx" ON "market_seller_follows" USING btree ("seller_id");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "market_reports" (
	"id" serial PRIMARY KEY NOT NULL,
	"listing_id" integer NOT NULL REFERENCES "market_listings"("id") ON DELETE cascade,
	"reporter_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
	"reason" text NOT NULL,
	"details" text,
	"status" text DEFAULT 'open' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "market_reports_listing_reporter_uq" ON "market_reports" USING btree ("listing_id","reporter_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "market_reports_status_idx" ON "market_reports" USING btree ("status","created_at");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "market_notifications" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
	"text" text NOT NULL,
	"href" text,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "market_notifications_user_idx" ON "market_notifications" USING btree ("user_id","created_at");
