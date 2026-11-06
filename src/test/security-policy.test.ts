/* The Content-Security-Policy (tools/security-policy.ts) must allow every outside service the code
 * calls, or that feature silently breaks in production only (the dev server has no policy).
 */
import fs from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';
import { CSP } from '../../tools/security-policy.ts';

const SRC = path.resolve(import.meta.dirname, '..');
const code = fs
  .readdirSync(SRC, { recursive: true })
  .map(String)
  .filter(
    (f) =>
      /\.tsx?$/.test(f) &&
      !/\.test\.tsx?$/.test(f) &&
      !f.startsWith('worker') &&
      !f.startsWith('test'),
  )
  .map((f) => fs.readFileSync(path.join(SRC, f), 'utf8'))
  .join('\n');

it.each([
  ['connect-src', 'https://api.bsky.app'],
  ['connect-src', 'https://public.api.bsky.app'],
  ['connect-src', 'https://nominatim.openstreetmap.org'],
  ['img-src', 'https://cdn.bsky.app'],
  ['img-src', 'https://i.ytimg.com'],
  ['frame-src', 'https://www.youtube-nocookie.com'],
  ['frame-src', 'https://player.twitch.tv'],
])('%s allows %s', (directive, host) => {
  expect(CSP[directive]).toContain(host);
});

it('every host the site fetches from is allowed', () => {
  const fetched = [...code.matchAll(/fetch\(\s*`?['"]?(https:\/\/[^/'"`$]+)/g)].map((m) => m[1]!);
  const listed = [...code.matchAll(/'(https:\/\/[a-z.-]+)\/xrpc'/g)].map((m) => m[1]!); // the Bluesky API hosts
  for (const host of [...fetched, ...listed]) expect(CSP['connect-src'], host).toContain(host);
  expect(listed.length).toBeGreaterThan(0);
});

it('scripts only come from the site itself', () => {
  expect(CSP['script-src']).toEqual(["'self'"]);
  expect(CSP['object-src']).toEqual(["'none'"]);
});
