/* Bike Lane Watch TO — Cloudflare Worker.
 * The site's pages and map files are static assets; Cloudflare serves them before this code runs.
 * This Worker adds two things:
 *   • On a timer, it reads Bluesky (crew reports), the site account's atmo.rsvp events and the City's road
 *     restrictions (removal permits), and saves the results in KV.
 *   • GET /api/status returns that saved result, so every visitor gets the same fresh data
 *     without each phone polling Bluesky. If it's missing or stale, the site reads Bluesky itself.
 */
// The same settings and Bluesky reader as the React app. Wrangler bundles the TypeScript itself.
// Those src/ files must stay free of browser-only code (window, document, import.meta.env).
import { CONFIG } from '../src/constants/config.ts';
import { loadAccountEvents } from '../src/lib/bluesky/events.ts';
import { createReader } from '../src/lib/bluesky/reader.ts';
import * as Permits from './permits.js';

const Bsky = createReader(CONFIG);

// Keep in step with "triggers.crons" in wrangler.jsonc.
const BLUESKY_CRON = '*/3 * * * *';
const PERMITS_CRON = '*/15 * * * *';
// KV on the Free plan allows 1,000 writes a day. Write when something changed, or at least this
// often so the site can tell the data is fresh (BLUESKY_STALE_MIN / PERMITS_STALE_MIN in src/services/status.ts).
// (EVENTS_STALE_MIN too.)
const HEARTBEAT_MS = { bluesky: 15 * 60e3, events: 60 * 60e3, permits: 60 * 60e3 };
const UA = 'BikeLaneWatchTO/1.0 (+https://torontobikelanewatch.com)';

async function save(env, key, data) {
  const prev = await env.STATUS.get(key, 'json');
  const same = prev && JSON.stringify(prev.data) === JSON.stringify(data);
  if (same && Date.now() - Date.parse(prev.checked) < HEARTBEAT_MS[key]) return false;
  await env.STATUS.put(key, JSON.stringify({ checked: new Date().toISOString(), changed: same ? prev.changed : new Date().toISOString(), data }));
  return true;
}

async function updateBluesky(env) {
  const profiles = await Bsky.resolveTrustedSources();
  const { reports, searchFailed } = await Bsky.loadReports(profiles);
  const items = reports.filter((s) => s.kind !== 'live'); // livestreams are parked on the feature/live-tab branch
  const trustedSources = profiles.map((p) => ({ handle: p.handle, did: p.did, avatar: p.avatar }));
  const wrote = await save(env, 'bluesky', { items, trustedSources, searchFailed });
  console.log(`bluesky: ${items.length} items${searchFailed ? ' (search failed)' : ''}${wrote ? ', saved' : ''}`);
}

// The PDS (the server that holds an account's records), from its DID document. Kept while this copy of the
// Worker stays loaded: accounts rarely move.
const pdsCache = new Map();
async function pdsOf(did) {
  if (pdsCache.has(did)) return pdsCache.get(did);
  const url = did.startsWith('did:web:') ? `https://${did.slice(8)}/.well-known/did.json` : `https://plc.directory/${encodeURIComponent(did)}`;
  const res = await fetch(url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`${did}: DID document HTTP ${res.status}`);
  const doc = await res.json();
  const pds = (doc.service || []).find((s) => String(s.id).endsWith('#atproto_pds'))?.serviceEndpoint;
  if (typeof pds !== 'string' || !pds.startsWith('https://')) throw new Error(`${did}: no PDS in its DID document`);
  pdsCache.set(did, pds.replace(/\/$/, ''));
  return pdsCache.get(did);
}

async function updateEvents(env) {
  const did = CONFIG.EVENTS_ACCOUNT;
  if (!did) return;
  const items = await loadAccountEvents(did, `${await pdsOf(did)}/xrpc`);
  const wrote = await save(env, 'events', { items });
  console.log(`events: ${items.length} upcoming${wrote ? ', saved' : ''}`);
}

async function updatePermits(env) {
  // PERMITS_FEED_URL is only for local testing (wrangler dev --var); production uses the City's URL.
  const res = await fetch(env.PERMITS_FEED_URL || Permits.FEED_URL, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(25000) });
  if (!res.ok) throw new Error(`road restrictions: HTTP ${res.status}`);
  const text = await res.text();
  if (text.length < 100000 || !text.startsWith('{"Closure"')) throw new Error(`road restrictions: unexpected response (${text.length} bytes)`);
  const seen = (await env.STATUS.get('permits:seen', 'json')) || {};
  const r = Permits.update(text, seen);
  if (JSON.stringify(r.seen) !== JSON.stringify(seen)) await env.STATUS.put('permits:seen', JSON.stringify(r.seen));
  const wrote = await save(env, 'permits', { works: r.works, review: r.review, cityWork: r.cityWork });
  console.log(`permits: scanned ${r.scanned} corridor records → ${r.works.length} works, ${r.review.length} to review, ${r.cityWork.length} other City work${wrote ? ', saved' : ''}`);
}

// Last failure per job, shown in /api/status so problems are visible without Cloudflare logs.
// (secure.toronto.ca sends an incomplete certificate chain that some TLS stacks reject.)
// A failure that keeps repeating is rewritten only when its message changes, or once an hour, so an
// outage doesn't spend a KV write on every run. "at" is when it was last recorded.
const ERROR_REFRESH_MS = 60 * 60e3;

async function run(env, job, fn) {
  try {
    await fn(env);
    const errors = await env.STATUS.get('errors', 'json');
    if (errors?.[job]) { delete errors[job]; await env.STATUS.put('errors', JSON.stringify(errors)); }
  } catch (e) {
    console.error(`${job} failed:`, e);
    const errors = (await env.STATUS.get('errors', 'json')) || {};
    const message = String(e?.message || e).slice(0, 300);
    const prev = errors[job];
    if (prev?.message === message && Date.now() - Date.parse(prev.at) < ERROR_REFRESH_MS) return;
    errors[job] = { at: new Date().toISOString(), message };
    await env.STATUS.put('errors', JSON.stringify(errors));
  }
}

async function status(env) {
  const [bluesky, events, permits, errors] = await Promise.all(['bluesky', 'events', 'permits', 'errors'].map((k) => env.STATUS.get(k, 'json')));
  return { v: 1, generated: new Date().toISOString(), bluesky, events, permits, errors: errors || {} };
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    // Only /api/* reaches here (run_worker_first in wrangler.jsonc); every other path is a file, or
    // index.html via the single-page-app fallback. Unknown /api/ paths get a plain 404.
    if (url.pathname !== '/api/status') return new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain' } });
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405, headers: { allow: 'GET, HEAD' } });

    // One KV read per minute per Cloudflare location, however many people are looking.
    const cache = caches.default;
    const key = new Request(`${url.origin}/api/status`);
    const hit = await cache.match(key);
    if (hit) return hit;
    const body = await status(env);
    const res = new Response(JSON.stringify(body), {
      status: body.bluesky || body.events || body.permits ? 200 : 503, // 503 until the first timer run has saved something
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
    else if (event.cron === BLUESKY_CRON) {
      // Events always (they show whether or not live crew reports are on). Nothing on the site reads the
      // Bluesky results while live crew reports are off, so don't spend CPU and KV writes on them then.
      // Manual test runs (below) still run it.
      await Promise.all([run(env, 'events', updateEvents), CONFIG.SHOW_LIVE && run(env, 'bluesky', updateBluesky)]);
    }
    else await Promise.all([run(env, 'bluesky', updateBluesky), run(env, 'events', updateEvents), run(env, 'permits', updatePermits)]); // manual test runs
  },
};
