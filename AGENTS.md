<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Canlıya Alma (Deployment) Kuralı

- Kullanıcı aksini açıkça söylemedikçe, projede yapılan **her kod veya yapılandırma değişikliğinden sonra** değişiklikleri mutlaka:
  1. `npm run typecheck` ve ilgili testlerle (`npm test`) doğrula,
  2. `git add` / `git commit` / `git push origin main` ile GitHub'a gönder,
  3. Canlı sunucuya (`mangastik.com` — `/var/www/mangastik`) aktar, veritabanı geçişi varsa `npm run db:setup` çalıştır, `npm run build` ile derle, `systemctl restart mangastik.service` ile servisi yenile ve canlı URL'lerde HTTP 200 döndüğünü doğrula.
- "Sadece yerel yap", "canlıya alma" veya "şimdilik pushlama" gibi açık bir talimat yoksa hiçbir değişikliği yalnızca yerelde bırakma.
- Güvenlik gereği sunucu parolalarını, `.env` / `/etc/mangastik.env` içeriğini veya gizli anahtarları kesinlikle git reposuna veya sohbet çıktısına yazma.

