import { describe, expect, it } from 'vitest';
import { run, save, status, type Env } from './jobs.ts';

/** An in-memory stand-in for Cloudflare KV, counting writes (the Free plan allows 1,000 a day). */
function fakeEnv() {
  const data = new Map<string, string>();
  let writes = 0;
  const STATUS = {
    async get(key: string) {
      const v = data.get(key);
      return v === undefined ? null : JSON.parse(v);
    },
    async put(key: string, value: string) {
      writes++;
      data.set(key, value);
    },
  };
  return { env: { STATUS } as unknown as Env, writes: () => writes };
}

describe('save', () => {
  it('skips the write when nothing changed recently, and writes a heartbeat later', async () => {
    const { env, writes } = fakeEnv();
    const t = Date.parse('2026-10-15T12:00:00Z');
    expect(await save(env, 'bluesky', { items: [] }, t)).toBe(true);
    expect(await save(env, 'bluesky', { items: [] }, t + 60e3)).toBe(false);
    expect(await save(env, 'bluesky', { items: [] }, t + 16 * 60e3)).toBe(true); // heartbeat: 15 min
    expect(writes()).toBe(2);
  });

  it('keeps "changed" when only the heartbeat was written', async () => {
    const { env } = fakeEnv();
    const t = Date.parse('2026-10-15T12:00:00Z');
    await save(env, 'permits', { works: [] }, t);
    await save(env, 'permits', { works: [] }, t + 61 * 60e3);
    const saved = await env.STATUS.get<{ changed: string; checked: string }>('permits', 'json');
    expect(saved!.changed).toBe(new Date(t).toISOString());
    expect(saved!.checked).toBe(new Date(t + 61 * 60e3).toISOString());
  });
});

describe('run', () => {
  it('records a failure in /api/status, and clears it after the next success', async () => {
    const { env } = fakeEnv();
    await run(env, 'permits', async () => {
      throw new Error('road restrictions: HTTP 500');
    });
    expect((await status(env)).errors.permits?.message).toBe('road restrictions: HTTP 500');
    await run(env, 'permits', async () => {});
    expect((await status(env)).errors.permits).toBeUndefined();
  });
});
