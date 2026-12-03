CREATE TABLE "news_click_events" (
	"id" serial PRIMARY KEY NOT NULL,
	"news_id" integer NOT NULL,
	"clicked_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shelf_follows" (
	"follower_id" uuid NOT NULL,
	"followed_user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "shelf_follows_follower_id_followed_user_id_pk" PRIMARY KEY("follower_id","followed_user_id")
);
--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "is_preorder" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "news_items" ADD COLUMN "highlight" text;--> statement-breakpoint
ALTER TABLE "volumes" ADD COLUMN "is_preorder" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "news_click_events" ADD CONSTRAINT "news_click_events_news_id_news_items_id_fk" FOREIGN KEY ("news_id") REFERENCES "public"."news_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shelf_follows" ADD CONSTRAINT "shelf_follows_follower_id_users_id_fk" FOREIGN KEY ("follower_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shelf_follows" ADD CONSTRAINT "shelf_follows_followed_user_id_users_id_fk" FOREIGN KEY ("followed_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "news_click_events_news_idx" ON "news_click_events" USING btree ("news_id","clicked_at");--> statement-breakpoint
CREATE INDEX "shelf_follows_followed_idx" ON "shelf_follows" USING btree ("followed_user_id");