CREATE TABLE IF NOT EXISTS "season_settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"mode" text DEFAULT 'auto' NOT NULL,
	"until" date,
	"effects" boolean DEFAULT true NOT NULL,
	"disabled" text DEFAULT '' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
