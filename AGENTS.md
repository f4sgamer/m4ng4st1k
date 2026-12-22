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

- Kullanıcı aksini açıkça söylemedikçe, projede yapılan **her kod veya yapılandırma değişikliğinden sonra** değişiklikleri mutlaka canlıya al:
  1. `npm run typecheck` ve ilgili testlerle (`npm test`) doğrula,
  2. `git add` / `git commit` / `git push origin main` ile GitHub'a gönder,
  3. **`git push origin main` otomatik olarak `.github/workflows/deploy.yml` (GitHub Actions) üzerinden canlı sunucuya (`mangastik.com`; sunucu adresi ve kullanıcısı yalnızca GitHub Secrets'ta) aktarır, `npm run db:setup`, `npm run build` ve `systemctl restart mangastik.service` çalıştırır.**
  4. Push sonrası mutlaka `gh run list --workflow=deploy.yml -L 1` ve `gh run watch` ile deploy işinin başarılı (`completed / success`) olduğunu ve `https://mangastik.com` adresinin HTTP 200 döndüğünü doğrula.
- "Sadece yerel yap", "canlıya alma" veya "şimdilik pushlama" gibi açık bir talimat yoksa hiçbir değişikliği yalnızca yerelde bırakma.
- Güvenlik gereği SSH anahtarları ve parolalar şifreli GitHub Secrets (`VPS_SSH_KEY`, `VPS_HOST`, `VPS_USER`) içinde saklanır. Repo herkese açıktır: sunucu IP'si, SSH kullanıcısı, e-posta adresleri gibi bilgileri de repoya yazma; parolaları, `.env` / `/etc/mangastik.env` içeriğini veya gizli anahtarları kesinlikle git reposuna veya sohbet çıktısına yazma.

