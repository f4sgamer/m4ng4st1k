-- Komik Şeyler mağazasının ilk taramasında tüm ürünler "Komikşeyler" yayınevine yazıldı; başka yayınevlerinin
-- ve ithal İngilizce baskıların ilanları yanlış seriler açtı. Bu mağazanın ilanları silinir, boş kalan cilt ve seriler temizlenir.
DELETE FROM listings WHERE store_id IN (SELECT id FROM stores WHERE slug = 'komik-seyler');--> statement-breakpoint
DELETE FROM volumes v WHERE NOT EXISTS (SELECT 1 FROM listings l WHERE l.volume_id = v.id)
  AND NOT EXISTS (SELECT 1 FROM collection_items c WHERE c.volume_id = v.id) AND NOT EXISTS (SELECT 1 FROM price_alerts a WHERE a.volume_id = v.id);--> statement-breakpoint
DELETE FROM series s WHERE NOT EXISTS (SELECT 1 FROM volumes v WHERE v.series_id = s.id) AND NOT EXISTS (SELECT 1 FROM favorites f WHERE f.series_id = s.id);
