/* Bike Lane Watch TO: the Cloudflare Worker.
 * The site's pages and map files are static assets (dist/, built by Vite); Cloudflare serves them
 * before this code runs. This Worker adds two things:
 *   • On a timer, it reads Bluesky (crew reports) and the City's road restrictions (removal permits)
 *     and saves the result in KV (src/worker/jobs.ts).
 *   • GET /api/status returns that saved result, so every visitor gets the same fresh data
 *     without each phone polling Bluesky. If it's missing or stale, the site reads Bluesky itself.
 *
 * Only a default export here: the Workers runtime treats every named export of this file as an
 * entry point and refuses to start if one isn't a handler. Helpers go in jobs.ts.
 */
import { type Env, run, status, updateBluesky, updatePermits } from './jobs.ts';

// Keep in step with "triggers.crons" in wrangler.jsonc.
const BLUESKY_CRON = '*/3 * * * *';
const PERMITS_CRON = '*/15 * * * *';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    // Only /api/* reaches here (run_worker_first in wrangler.jsonc); every other path is a file, or
    // index.html via the single-page-app fallback. Unknown /api/ paths get a plain 404.
    if (url.pathname !== '/api/status')
      return new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain' } });
    if (request.method !== 'GET' && request.method !== 'HEAD')
      return new Response('Method not allowed', { status: 405, headers: { allow: 'GET, HEAD' } });

    // One KV read per minute per Cloudflare location, however many people are looking.
    const cache = caches.default;
    const key = new Request(`${url.origin}/api/status`);
    const hit = await cache.match(key);
    if (hit) return hit;
    const body = await status(env);
    const res = new Response(JSON.stringify(body), {
      status: body.bluesky || body.permits ? 200 : 503, // 503 until the first timer run has saved something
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
    // Separate timers so each run stays inside the Free plan's 10 ms CPU limit.
    if (event.cron === PERMITS_CRON) await run(env, 'permits', updatePermits);
    else if (event.cron === BLUESKY_CRON) await run(env, 'bluesky', updateBluesky);
    else
      await Promise.all([run(env, 'bluesky', updateBluesky), run(env, 'permits', updatePermits)]); // manual test runs
  },
} satisfies ExportedHandler<Env>;
