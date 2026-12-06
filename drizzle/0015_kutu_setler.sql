ALTER TABLE "volumes" ADD COLUMN IF NOT EXISTS "is_set" boolean DEFAULT false NOT NULL;--> statement-breakpoint
DROP INDEX IF EXISTS "volumes_series_number_uq";--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "volumes_series_number_uq" ON "volumes" USING btree ("series_id","number") WHERE NOT "volumes"."is_set";
