// The Worker's jobs: reading Bluesky and the City's permits on a timer, saving to KV, and reading
// it back for /api/status. index.ts wires them to Cloudflare. Kept in a separate module because the
// Workers runtime treats every named export of the main module as an entry point.
import { createBluesky } from '../shared/bsky.ts';
import { config } from '../shared/config.ts';
import type { BlueskyData, PermitsData, Saved, StatusPayload } from '../shared/types.ts';
import * as Permits from './permits.ts';

// Keep in step with "triggers.crons" in wrangler.jsonc.
export const BLUESKY_CRON = '*/3 * * * *';
export const PERMITS_CRON = '*/15 * * * *';

// v2's own keys, so v1's saved data and v2's never mix.
const KEY = {
  bluesky: 'v2:bluesky',
  permits: 'v2:permits',
  seen: 'v2:permits:seen',
  errors: 'v2:errors',
} as const;
type Job = 'bluesky' | 'permits';
type Errors = StatusPayload['errors'];

// KV on the Free plan allows 1,000 writes a day. Write when something changed, or at least this
// often so the app can tell the data is fresh.
const HEARTBEAT_MS: Record<Job, number> = { bluesky: 15 * 60e3, permits: 60 * 60e3 };
const UA = 'BikeLaneWatchTO/2.0 (+https://torontobikelanewatch.com)';

async function save<T>(env: Env, job: Job, data: T, now = Date.now()): Promise<boolean> {
  const prev = await env.STATUS.get<Saved<T>>(KEY[job], 'json');
  const same = prev && JSON.stringify(prev.data) === JSON.stringify(data);
  if (same && now - Date.parse(prev.checked) < HEARTBEAT_MS[job]) return false;
  const iso = new Date(now).toISOString();
  const saved: Saved<T> = { checked: iso, changed: same ? prev.changed : iso, data };
  await env.STATUS.put(KEY[job], JSON.stringify(saved));
  return true;
}

export async function updateBluesky(env: Env) {
  const Bsky = createBluesky(config, (url, init) =>
    fetch(url, { ...init, headers: { 'user-agent': UA } }),
  );
  const trustedSources = await Bsky.resolveTrustedSources();
  const { list, searchFailed } = await Bsky.loadItems(trustedSources);
  // Livestreams are parked, so they're dropped here.
  const items = list.filter((s) => s.kind !== 'live');
  const wrote = await save<BlueskyData>(env, 'bluesky', { items, trustedSources, searchFailed });
  console.log(`bluesky: ${items.length} items${searchFailed ? ' (search failed)' : ''}${wrote ? ', saved' : ''}`);
}

export async function updatePermits(env: Env) {
  // PERMITS_FEED_URL is only for local testing (wrangler dev --var); production uses the City's URL.
  const res = await fetch(env.PERMITS_FEED_URL || Permits.FEED_URL, {
    headers: { 'user-agent': UA },
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok) throw new Error(`road restrictions: HTTP ${res.status}`);
  const text = await res.text();
  if (text.length < 100000 || !text.startsWith('{"Closure"')) {
    throw new Error(`road restrictions: unexpected response (${text.length} bytes)`);
  }
  const seen = (await env.STATUS.get<Permits.Seen>(KEY.seen, 'json')) ?? {};
  const r = Permits.update(text, seen);
  if (JSON.stringify(r.seen) !== JSON.stringify(seen)) await env.STATUS.put(KEY.seen, JSON.stringify(r.seen));
  const wrote = await save<PermitsData>(env, 'permits', { works: r.works, review: r.review });
  console.log(
    `permits: scanned ${r.scanned} corridor records → ${r.works.length} works, ${r.review.length} to review${wrote ? ', saved' : ''}`,
  );
}

// The last failure per job, shown in /api/status so problems are visible without Cloudflare's logs.
// (secure.toronto.ca sends an incomplete certificate chain that some TLS stacks reject.)
export async function run(env: Env, job: Job, fn: (env: Env) => Promise<void>) {
  try {
    await fn(env);
    const errors = await env.STATUS.get<Errors>(KEY.errors, 'json');
    if (errors?.[job]) {
      delete errors[job];
      await env.STATUS.put(KEY.errors, JSON.stringify(errors));
    }
  } catch (e) {
    console.error(`${job} failed:`, e);
    const errors = (await env.STATUS.get<Errors>(KEY.errors, 'json')) ?? {};
    errors[job] = { at: new Date().toISOString(), message: String((e as Error)?.message ?? e).slice(0, 300) };
    await env.STATUS.put(KEY.errors, JSON.stringify(errors));
  }
}

export async function status(env: Env): Promise<StatusPayload> {
  const [bluesky, permits, errors] = await Promise.all([
    env.STATUS.get<Saved<BlueskyData>>(KEY.bluesky, 'json'),
    env.STATUS.get<Saved<PermitsData>>(KEY.permits, 'json'),
    env.STATUS.get<Errors>(KEY.errors, 'json'),
  ]);
  return { v: 2, generated: new Date().toISOString(), bluesky, permits, errors: errors ?? {} };
}

