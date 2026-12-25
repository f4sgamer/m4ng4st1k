CREATE TABLE IF NOT EXISTS "catalog_fixes" (
	"key" text PRIMARY KEY NOT NULL,
	"details" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"applied_at" timestamp with time zone DEFAULT now() NOT NULL
);
