-- D&R ISBN araması eklendi: yalnızca Kitapseç'te aranıp bulunamayan ciltler hemen yeniden denensin.
UPDATE "volumes" SET "cover_checked_at" = NULL WHERE "cover_url" IS NULL;
