# DWA Lahore — Full Cloudflare Pages + D1 + Auth System

Built using the same Cloudflare Pages Functions + D1 architecture as your Moksha project:
- Real **Admin Auth** (`/control`) with `HttpOnly` signed session cookie (`ADMIN_PASSWORD` env var)
- Real **Patient Auth** (`/my-bookings`) with PBKDF2-SHA256 password hashing & stored visit history
- Real **Live Token Tracker** (`/track`)
- Continuous daily **DL DD-MM-001** token engine (`Asia/Karachi` PKT timezone)
- Dynamic **Doctors / Staff**, **Services**, **Patient Accounts**, and **Webhook Log** backed by **D1**
- All 12 clinic images stored statically in `public/images/` (**zero images in D1**)
- Hardened `public/_headers` + `public/_redirects`

## GitHub Desktop → Cloudflare Dashboard Steps (No CLI Required)
1. Unzip this folder.
2. Open **GitHub Desktop**, create a new repository folder (`dwa-lahore`), paste all extracted files inside, click **Commit to main**, then **Push origin**.
3. Open **Cloudflare Dashboard → Storage & Databases → D1 SQL Database → Create**, name it `dwa-lahore-db`.
4. Open its **Console** tab, paste everything from `db/schema.sql`, and click **Execute**.
5. Open **Workers & Pages → Create → Pages → Connect to Git**, select your `dwa-lahore` GitHub repo:
   - Framework preset: **None**
   - Build output directory: **`public`**
6. Inside your new Pages project go to **Settings → Functions → D1 database bindings**:
   - Variable name: **`DB`**
   - D1 database: **`dwa-lahore-db`**
7. Go to **Settings → Environment variables** and add:
   - `ADMIN_PASSWORD` = (your strong admin password)
   - `WEBHOOK_URL` = (optional WhatsApp / n8n webhook URL)
8. Trigger a redeploy — your live website (`/`), token tracker (`/track`), patient portal (`/my-bookings`), and protected admin panel (`/control`) are live!
