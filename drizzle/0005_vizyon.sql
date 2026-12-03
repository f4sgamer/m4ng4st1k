CREATE TABLE "wishlist_items" (
	"user_id" uuid NOT NULL,
	"volume_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "wishlist_items_user_id_volume_id_pk" PRIMARY KEY("user_id","volume_id")
);
--> statement-breakpoint
ALTER TABLE "price_alerts" ALTER COLUMN "target_price" SET DEFAULT 0;--> statement-breakpoint
ALTER TABLE "collection_items" ADD COLUMN "read" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "collection_items" ADD COLUMN "paid_price" integer;--> statement-breakpoint
ALTER TABLE "price_alerts" ADD COLUMN "kind" text DEFAULT 'price' NOT NULL;--> statement-breakpoint
ALTER TABLE "series" ADD COLUMN "jp_status" "series_status";--> statement-breakpoint
ALTER TABLE "series" ADD COLUMN "jp_volumes" integer;--> statement-breakpoint
ALTER TABLE "series" ADD COLUMN "anime_note" text;--> statement-breakpoint
ALTER TABLE "series" ADD COLUMN "anime_resume_volume" integer;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "handle" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "shelf_public" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "wishlist_digest" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "wishlist_items" ADD CONSTRAINT "wishlist_items_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wishlist_items" ADD CONSTRAINT "wishlist_items_volume_id_volumes_id_fk" FOREIGN KEY ("volume_id") REFERENCES "public"."volumes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "wishlist_items_volume_idx" ON "wishlist_items" USING btree ("volume_id");--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_handle_unique" UNIQUE("handle");