// Bike Lane Watch TO: Cloudflare Worker. The built app is served as static files before this code
// runs. The Worker adds two things:
//   • On a timer, it reads Bluesky (crew reports) and the City's road restrictions (removal permits)
//     and saves the result in KV.
//   • GET /api/status returns that saved result, so every visitor gets the same fresh data without
//     each phone polling Bluesky. If it's missing or stale, the app reads Bluesky itself.
import { BLUESKY_CRON, PERMITS_CRON, run, status, updateBluesky, updatePermits } from './jobs.ts';

// Only the default export: the Workers runtime treats any other export here as an entry point.
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname !== '/api/status') return env.ASSETS.fetch(request);
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Method not allowed', { status: 405, headers: { allow: 'GET, HEAD' } });
    }
    // One KV read per minute per Cloudflare location, however many people are looking.
    const cache = caches.default;
    const key = new Request(`${url.origin}/api/status`);
    const hit = await cache.match(key);
    if (hit) return hit;
    const body = await status(env);
    const res = new Response(JSON.stringify(body), {
      // 503 until the first timer run has saved something.
      status: body.bluesky || body.permits ? 200 : 503,
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'public, max-age=60',
        'x-content-type-options': 'nosniff',
      },
    });
    if (res.status === 200) ctx.waitUntil(cache.put(key, res.clone()));
    return res;
  },

  async scheduled(event, env) {
    // Separate timers, so each run stays inside the Free plan's 10 ms CPU limit.
    if (event.cron === PERMITS_CRON) await run(env, 'permits', updatePermits);
    else if (event.cron === BLUESKY_CRON) await run(env, 'bluesky', updateBluesky);
    else await Promise.all([run(env, 'bluesky', updateBluesky), run(env, 'permits', updatePermits)]);
  },
} satisfies ExportedHandler<Env>;
