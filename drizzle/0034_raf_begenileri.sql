CREATE TABLE IF NOT EXISTS "shelf_likes" (
	"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
	"shelf_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "shelf_likes_user_id_shelf_user_id_pk" PRIMARY KEY("user_id","shelf_user_id")
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "shelf_likes_shelf_idx" ON "shelf_likes" USING btree ("shelf_user_id");
