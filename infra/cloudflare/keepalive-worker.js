/**
 * Lightweight Cloudflare Worker companion handling 10-minute Cron pings
 * to keep Render free-tier PharmacyPulse API awake (0 GitHub Actions minutes used).
 */
export default {
  async fetch() {
    return new Response("PharmacyPulse Keep-Alive Worker OK", { status: 200 });
  },

  async scheduled(_controller, env, ctx) {
    const target = env.API_HEALTH_URL || "https://pharmacypulse-api.onrender.com/api/health";
    ctx.waitUntil(fetch(target, { method: "GET" }).catch(() => null));
  },
};
