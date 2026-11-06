/* The Worker's jobs: read Bluesky and the City's permits, and save the results in KV for /api/status.
 * Kept out of index.ts because the Workers runtime only allows a default export there.
 */
import type { KVNamespace } from '@cloudflare/workers-types';
import { CONFIG } from '../config.ts';
import { createBlueskyReader } from '../components/bsky/bsky.ts';
import type { StatusPayload } from '../shared/types.ts';
import * as Permits from './permits.ts';

export interface Env {
  /** Saved status for /api/status. Created by Wrangler on the first deploy (see wrangler.jsonc). */
  STATUS: KVNamespace;
  /** Only for local testing (`wrangler dev --var PERMITS_FEED_URL:…`); production reads the City's URL. */
  PERMITS_FEED_URL?: string;
}

export type Job = 'bluesky' | 'permits';

const Bsky = createBlueskyReader(CONFIG);

// KV on the Free plan allows 1,000 writes a day. Write when something changed, or at least this
// often so the site can tell the data is fresh.
const HEARTBEAT_MS: Record<Job, number> = { bluesky: 15 * 60e3, permits: 60 * 60e3 };
const UA = 'BikeLaneWatchTO/1.0 (+https://torontobikelanewatch.com)';

/** Saves a job's result, unless it's unchanged and was saved recently. Resolves true if it wrote. */
export async function save(env: Env, key: Job, data: unknown, now = Date.now()) {
  const prev = await env.STATUS.get<{ checked: string; changed: string; data: unknown }>(key, 'json');
  const same = !!prev && JSON.stringify(prev.data) === JSON.stringify(data);
  if (same && now - Date.parse(prev.checked) < HEARTBEAT_MS[key]) return false;
  const at = new Date(now).toISOString();
  await env.STATUS.put(key, JSON.stringify({ checked: at, changed: same ? prev.changed : at, data }));
  return true;
}

export async function updateBluesky(env: Env) {
  const profiles = await Bsky.resolveTrustedSources();
  const { list, searchFailed } = await Bsky.loadItems(profiles);
  const items = list.filter((s) => s.kind !== 'live'); // livestreams: not shown anywhere yet
  const trustedSources = profiles.map((p) => ({ handle: p.handle, did: p.did, avatar: p.avatar }));
  const wrote = await save(env, 'bluesky', { items, trustedSources, searchFailed });
  console.log(
    `bluesky: ${items.length} items${searchFailed ? ' (search failed)' : ''}${wrote ? ', saved' : ''}`,
  );
}

export async function updatePermits(env: Env) {
  const res = await fetch(env.PERMITS_FEED_URL || Permits.FEED_URL, {
    headers: { 'user-agent': UA },
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok) throw new Error(`road restrictions: HTTP ${res.status}`);
  const text = await res.text();
  if (text.length < 100000 || !text.startsWith('{"Closure"'))
    throw new Error(`road restrictions: unexpected response (${text.length} bytes)`);
  const seen = (await env.STATUS.get<Permits.Seen>('permits:seen', 'json')) || {};
  const r = Permits.update(text, seen);
  if (JSON.stringify(r.seen) !== JSON.stringify(seen))
    await env.STATUS.put('permits:seen', JSON.stringify(r.seen));
  const wrote = await save(env, 'permits', { works: r.works, review: r.review, cityWork: r.cityWork });
  console.log(
    `permits: scanned ${r.scanned} corridor records → ${r.works.length} works, ${r.review.length} to review, ${r.cityWork.length} other City work${wrote ? ', saved' : ''}`,
  );
}

type Errors = StatusPayload['errors'];

/**
 * Runs a job and records its last failure, shown in /api/status so problems are visible without
 * Cloudflare's logs. (secure.toronto.ca sends an incomplete certificate chain that some TLS stacks reject.)
 */
export async function run(env: Env, job: Job, fn: (env: Env) => Promise<void>) {
  try {
    await fn(env);
    const errors = await env.STATUS.get<Errors>('errors', 'json');
    if (errors?.[job]) {
      delete errors[job];
      await env.STATUS.put('errors', JSON.stringify(errors));
    }
  } catch (e) {
    console.error(`${job} failed:`, e);
    const errors = (await env.STATUS.get<Errors>('errors', 'json')) || {};
    errors[job] = { at: new Date().toISOString(), message: String((e as Error)?.message || e).slice(0, 300) };
    await env.STATUS.put('errors', JSON.stringify(errors));
  }
}

/** Everything /api/status returns. */
export async function status(env: Env): Promise<StatusPayload> {
  const [bluesky, permits, errors] = await Promise.all([
    env.STATUS.get<StatusPayload['bluesky']>('bluesky', 'json'),
    env.STATUS.get<StatusPayload['permits']>('permits', 'json'),
    env.STATUS.get<Errors>('errors', 'json'),
  ]);
  return { v: 1, generated: new Date().toISOString(), bluesky, permits, errors: errors || {} };
}
