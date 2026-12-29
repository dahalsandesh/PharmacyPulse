# Recommended Hosting & Keep-Alive Setup (Free-Tier Friendly)

## Why Render for Backend (Instead of Vercel Serverless)
PharmacyPulse uses **Express 5 + MongoDB (Mongoose) + `node-cron`** (daily expiry alerts, low-stock checks, daily report rollups). On Vercel serverless:
- Functions cold-start and shut down after idle windows.
- `node-cron` jobs do **not** run reliably in serverless containers.

**Recommended split (same proven pattern as PasalOS):**
- **Backend API:** **Render Free Web Service** using [`infra/render/render.yaml`](render/render.yaml) (persistent Node runtime, native `/api/health` check, reliable `node-cron`).
- **Frontend PWA:** **Vercel** OR **Cloudflare Pages/Workers** (static Vite build, `VITE_API_URL=https://pharmacypulse-api.onrender.com/api`).
- **Keep-Alive (Zero GitHub Actions Minutes!):** Deploy [`infra/cloudflare/keepalive-worker.js`](cloudflare/keepalive-worker.js) on Cloudflare Workers Free tier (100,000 req/day, 10-minute cron trigger) so Render never sleeps for 15-minute inactivity — **without burning your GitHub Free Actions runner limit**.
- **Object Storage (Cloudflare R2):** Reuse your existing **`pasal-os`** R2 bucket with prefix **`pharmacypulse/`** (e.g., `pharmacypulse/logos/...`, `pharmacypulse/medicines/...`) — no new bucket required unless you prefer full isolation.
