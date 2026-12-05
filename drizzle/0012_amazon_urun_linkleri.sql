ALTER TABLE "volumes" ADD COLUMN "amazon_asin" text;--> statement-breakpoint
CREATE INDEX "volumes_amazon_asin_idx" ON "volumes" USING btree ("amazon_asin");--> statement-breakpoint
UPDATE "affiliate_partners"
SET "tracking_tag" = 'mangastik-21', "updated_at" = now()
WHERE "slug" = 'amazon-tr' AND ("tracking_tag" IS NULL OR btrim("tracking_tag") = '');--> statement-breakpoint
UPDATE "volumes"
SET "amazon_asin" = '6257586496'
WHERE ("isbn" = '9786257586498' OR "slug" = 'your-lie-in-april-nisan-yalani-cilt-1')
  AND ("amazon_asin" IS NULL OR btrim("amazon_asin") = '');