ALTER TABLE "volumes" ADD COLUMN IF NOT EXISTS "cover_rejected" text[] DEFAULT '{}'::text[] NOT NULL;
