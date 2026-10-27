import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StatusPayload } from '../shared/types.ts';
import worker from './index.ts';
import { PERMITS_CRON } from './jobs.ts';

/** An in-memory stand-in for the STATUS KV namespace that counts writes. */
function fakeKV() {
  const store = new Map<string, string>();
  const kv = {
    puts: 0,
    async get(key: string, type?: string) {
      const v = store.get(key);
      return v == null ? null : type === 'json' ? JSON.parse(v) : v;
    },
    async put(key: string, value: string) {
      kv.puts++;
      store.set(key, value);
    },
  };
  return kv;
}

const ctx = { waitUntil: () => {}, passThroughOnException: () => {} } as unknown as ExecutionContext;
let kv: ReturnType<typeof fakeKV>;
let env: Env;

beforeEach(() => {
  kv = fakeKV();
  env = {
    STATUS: kv,
    ASSETS: { fetch: () => new Response('static file') },
    PERMITS_FEED_URL: '',
  } as unknown as Env;
  vi.stubGlobal('caches', { default: { match: async () => undefined, put: async () => {} } });
});
afterEach(() => vi.unstubAllGlobals());

const get = (path: string) => worker.fetch(new Request(`https://example.test${path}`), env, ctx);
const runPermits = () => worker.scheduled({ cron: PERMITS_CRON } as ScheduledController, env);

// A feed big enough to pass the Worker's sanity check, with one removal permit in it.
const removal = {
  id: 'Tor-RD032026-228',
  road: 'Bloor St W',
  latitude: '43.6470',
  longitude: '-79.5120',
  fromRoad: 'Royal York Rd',
  toRoad: 'Clissold Rd',
  maxImpact: 'High',
  startTime: String(Date.parse('2026-10-13T04:01:00Z')),
  endTime: String(Date.parse('2026-11-18T04:59:00Z')),
  description: 'Toronto-TMC: Removal of asphalt and line marking. New asphalt and line configuration works.',
};
const filler = Array.from({ length: 200 }, (_, i) => ({ id: `F${i}`, road: 'Queen St E', description: 'x'.repeat(600) }));
const FEED = `{"Closure": [${[removal, ...filler].map((r) => JSON.stringify(r)).join(',')}]}`;

describe('worker', () => {
  it('hands every path except /api/status to the static files', async () => {
    expect(await (await get('/anything-else')).text()).toBe('static file');
  });

  it('answers /api/status with 503 until a timer has saved something', async () => {
    const res = await get('/api/status');
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ v: 2, bluesky: null, permits: null });
  });

  it('saves removal permits on the permits timer and serves them', async () => {
    vi.stubGlobal('fetch', async () => new Response(FEED));
    await runPermits();
    const res = await get('/api/status');
    expect(res.status).toBe(200);
    const body = (await res.json()) as StatusPayload;
    expect(body.permits?.data.works.map((w) => w.id)).toEqual(['permit-Tor-RD032026-228']);
    expect(body.errors).toEqual({});
  });

  it('skips the KV write when nothing changed (Free plan: 1,000 writes a day)', async () => {
    vi.stubGlobal('fetch', async () => new Response(FEED));
    await runPermits();
    const writes = kv.puts;
    await runPermits();
    expect(kv.puts).toBe(writes);
  });

  it('shows a failed job in /api/status, and clears it after the next success', async () => {
    vi.stubGlobal('fetch', async () => new Response('nope', { status: 502 }));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await runPermits();
    let body = (await (await get('/api/status')).json()) as StatusPayload;
    expect(body.errors.permits?.message).toBe('road restrictions: HTTP 502');

    vi.stubGlobal('fetch', async () => new Response(FEED));
    await runPermits();
    body = (await (await get('/api/status')).json()) as StatusPayload;
    expect(body.errors).toEqual({});
  });
});
