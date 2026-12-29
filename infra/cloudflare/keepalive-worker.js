/**
 * Lightweight Cloudflare Worker serving static Vite PWA assets (single-page-application)
 * and running a 10-minute Cron ping to keep Render free-tier PharmacyPulse API awake
 * without using GitHub Actions runner minutes.
 */
export default {
  async fetch(request, env) {
    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response("PharmacyPulse Keep-Alive Worker OK", { status: 200 });
  },

  async scheduled(_controller, env, ctx) {
    const target = env.API_HEALTH_URL || "https://pharmacypulse-api.onrender.com/api/health";
    ctx.waitUntil(fetch(target, { method: "GET" }).catch(() => null));
  },
};
