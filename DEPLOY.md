# Deploying ZomVibe to `https://zomvibe.com`

ZomVibe is configured for **Cloudflare Workers with Static Assets + Cloudflare D1** so `npx wrangler deploy` (and Cloudflare Git auto-deploys) work out of the box.

## 1. Automatic Git Deployment (Already Configured)
- **Build command:** `npm run build`
- **Deploy command:** `npx wrangler deploy`
- Static assets in `dist/` are served from Cloudflare's edge, and `/api/*` routes are handled by `worker/index.ts`.

## 2. Connect Custom Domain (`zomvibe.com`)
1. Open **Cloudflare Dashboard → Workers & Pages → `zomvibe` → Settings → Domains & Routes**.
2. Click **Add → Custom domain** and enter **`zomvibe.com`** (and `www.zomvibe.com`).

## 3. Enable Global Cloud Accounts & Leaderboard (Cloudflare D1)
Until D1 is bound, ZomVibe automatically uses local browser accounts. To enable global multi-user accounts & leaderboards across all devices:
1. Create a D1 database named `zomvibe-db`:
   ```bash
   npx wrangler d1 create zomvibe-db
   npx wrangler d1 execute zomvibe-db --remote --file=./schema.sql
   ```
2. In **Cloudflare Dashboard → Workers & Pages → `zomvibe` → Settings → Bindings**, add a **D1 Database** binding:
   - **Variable name:** `DB`
   - **D1 database:** `zomvibe-db`
3. Redeploy — `/api/health` will return `{ "ok": true }` and the login screen will automatically show **Connected to ZomVibe.com Cloud Leaderboard**!
