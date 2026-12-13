# Deploying ZomVibe to `https://zomvibe.com`

ZomVibe is pre-configured for **Cloudflare Pages + Cloudflare D1 (Free Tier)** so you get:
- Global CDN + instant automatic SSL for `zomvibe.com`
- Real multi-user accounts (username + PBKDF2-SHA256 salted passwords)
- Global High-Score Leaderboard stored in Cloudflare D1 SQLite

---

## Step 1: Log in to Cloudflare Wrangler
Run in `/Users/gayratkhuja/zomvibe`:
```bash
npx wrangler login
```

## Step 2: Create the D1 Database & Apply Schema
```bash
npx wrangler d1 create zomvibe-db
```
Copy the `database_id` printed in the terminal and paste it into `wrangler.toml` (replacing `REPLACE_WITH_YOUR_D1_DATABASE_ID`).

Then initialize the tables in production:
```bash
npx wrangler d1 execute zomvibe-db --remote --file=./schema.sql
```

## Step 3: Build & Deploy to Cloudflare Pages
```bash
npm run build
npx wrangler pages deploy dist --project-name=zomvibe
```

## Step 4: Bind the D1 Database & Connect `zomvibe.com`
1. Open the **Cloudflare Dashboard → Workers & Pages → `zomvibe`**.
2. Go to **Settings → Bindings → Add → D1 Database**:
   - Variable name: `DB`
   - D1 database: `zomvibe-db`
3. Go to **Custom domains → Set up a custom domain**:
   - Enter **`zomvibe.com`** (and optionally `www.zomvibe.com`).
   - If `zomvibe.com` is on Cloudflare DNS, it configures DNS + SSL automatically in ~60 seconds. If your domain is at Namecheap/GoDaddy, point the CNAME record shown by Cloudflare to `zomvibe.pages.dev`.

Once bound, `/api/health` returns `{ "ok": true }` and ZomVibe automatically switches from Local Profile Mode to **Cloud Leaderboard Mode**!
