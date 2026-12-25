# DWA Lahore — Next.js (Static Export) + Cloudflare Pages Functions + D1

No Gmail OTP included (testing phase). Uses clean Phone/Email + Password authentication backed by D1.

## GitHub Desktop → Cloudflare Pages Setup (Exact Defaults)
1. Extract this zip **directly into the root** of your GitHub repo folder (you must see `package.json`, `next.config.mjs`, `src/`, `public/`, `functions/`, `db/` at the top level — NOT inside an extra subfolder!).
2. Commit & Push with **GitHub Desktop**.
3. In **Cloudflare Pages → Settings → Build & Deployments**:
   - Framework preset: **Next.js (Static HTML Export)**
   - Build command: **`npm run build`**
   - Build output directory: **`out`**
4. Create D1 database `dwa-lahore-db`, open its **Console**, paste `db/schema.sql`, and click **Execute**.
5. In Pages **Settings → Functions → D1 database bindings**, add binding **`DB`** → **`dwa-lahore-db`**.
6. In Pages **Settings → Environment variables**, add **`ADMIN_PASSWORD`** (and optional **`WEBHOOK_URL`**).
7. Click **Retry deployment** — done!
