ALTER TABLE "stores" ALTER COLUMN "shipping_fee" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "stores" ALTER COLUMN "shipping_fee" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "publisher_id" integer;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "raw_author" text;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "raw_release_date" date;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "cover_url" text;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "isbn_checked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_publisher_id_publishers_id_fk" FOREIGN KEY ("publisher_id") REFERENCES "public"."publishers"("id") ON DELETE no action ON UPDATE no action;