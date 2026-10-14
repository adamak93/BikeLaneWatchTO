#!/usr/bin/env node
// Pre-deploy checks. Runs the site's own core.js and basemap.js under Node (no dependencies).
//   node tools/check.mjs              # development: problems that would mislead visitors fail; setup gaps warn
//   node tools/check.mjs --release    # also fails on setup gaps (no trusted sources) — used by tools/release.mjs
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const SITE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'site');
const RELEASE = process.argv.includes('--release');
const ALLOW_NO_SOURCES = process.argv.includes('--allow-no-trusted-sources');
const read = (f) => fs.readFileSync(path.join(SITE, f), 'utf8');
const results = []; const warnings = [];
const warn = (msg) => warnings.push(msg);
async function test(name, fn) {
  try { await fn(); results.push([true, name]); } catch (e) { results.push([false, name, e.message]); }
}
function ok(cond, msg) { if (!cond) throw new Error(msg); }
const near = (a, b, metres) => {
  const dy = (a[0] - b[0]) * 110540; const dx = (a[1] - b[1]) * 111320 * Math.cos((a[0] * Math.PI) / 180);
  return Math.hypot(dx, dy) <= metres;
};
const lineKm = (pts) => pts.slice(1).reduce((sum, p, i) => {
  const q = pts[i]; const dy = (p[0] - q[0]) * 110.54; const dx = (p[1] - q[1]) * 111.32 * Math.cos((p[0] * Math.PI) / 180);
  return sum + Math.hypot(dx, dy);
}, 0);

// ── Load the browser code into sandboxes ──
const coreCtx = vm.createContext({ console, URL, Intl, Date, Math, location: { hostname: 'bikelanewatch.example' } });
vm.runInContext(read('core.js'), coreCtx, { filename: 'core.js' });
const Core = coreCtx.BLWCore;

const cfgCtx = vm.createContext({ window: {} });
vm.runInContext(read('config.js'), cfgCtx, { filename: 'config.js' });
const C = cfgCtx.window.SITE_CONFIG;

const mapCtx = vm.createContext({
  console, Math, Promise, setTimeout, clearTimeout,
  matchMedia: () => ({ matches: false }),
  fetch: async (url) => {
    const file = path.join(SITE, url.split('?')[0]);
    return { ok: fs.existsSync(file), status: 404, json: async () => JSON.parse(fs.readFileSync(file, 'utf8')) };
  },
});
mapCtx.window = mapCtx;
vm.runInContext(read('basemap.js'), mapCtx, { filename: 'basemap.js' });
const VM = mapCtx.VectorMap;
VM.load('map/');

// ── Fixtures shaped like real Bluesky API responses ──
const TAG = C.HASHTAG;
const enc = new TextEncoder();
const facet = (text, sub, feature) => { const i = enc.encode(text.slice(0, text.indexOf(sub))).length; return { index: { byteStart: i, byteEnd: i + enc.encode(sub).length }, features: [feature] }; };
function post(text, { links = [], embed } = {}) {
  const facets = [facet(text, `#${TAG}`, { $type: 'app.bsky.richtext.facet#tag', tag: TAG })];
  for (const [shown, full] of links) facets.push(facet(text, shown, { $type: 'app.bsky.richtext.facet#link', uri: full }));
  return {
    uri: 'at://did:plc:test123/app.bsky.feed.post/3abc', cid: 'x',
    author: { did: 'did:plc:test123', handle: 'reporter.bsky.social', labels: [] },
    record: { $type: 'app.bsky.feed.post', text, createdAt: '2026-10-14T11:35:00.000Z', facets },
    embed, indexedAt: '2026-10-14T11:35:01.000Z',
  };
}
// Bluesky's composer shortens long links in the visible text; the full URL lives in the facet.
const reportText = `🚧 Crew removing lane #${TAG}\nWhere: Bloor St W & Islington Ave\nHeading: East\nWhen: 2026-10-14 07:30\nGPS: 43.64468,-79.52345\nyoutube.com/watch?v=dQw4w9...`;
const reportPost = post(reportText, {
  links: [['youtube.com/watch?v=dQw4w9...', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ']],
  embed: { $type: 'app.bsky.embed.images#view', images: [{ thumb: 'https://cdn.bsky.app/img/feed_thumbnail/plain/x/y', fullsize: 'https://cdn.bsky.app/img/feed_fullsize/plain/x/y', alt: 'Trucks on Bloor' }] },
});
const liveText = `🔴 LIVE at a bike lane removal #${TAG}\nLive: youtube.com/live/dQw4w9WgXcQ\nWhere: Bloor St W & Royal York Rd`;
const livePost = post(liveText, { links: [['youtube.com/live/dQw4w9WgXcQ', 'https://www.youtube.com/live/dQw4w9WgXcQ?si=abc']] });
const twitchText = `🔴 LIVE #${TAG}\nLive: twitch.tv/somestreamer`;
const twitchPost = post(twitchText, { links: [['twitch.tv/somestreamer', 'https://www.twitch.tv/somestreamer']] });

// ── core.js ──
await test('report post → map item (where, heading, Toronto time, GPS)', () => {
  const it = Core.toItem(reportPost);
  ok(it.kind === 'sighting', `kind ${it.kind}`);
  ok(it.where === 'Bloor St W & Islington Ave', `where ${it.where}`);
  ok(it.heading === 'East', `heading ${it.heading}`);
  ok(it.when.toISOString() === '2026-10-14T11:30:00.000Z', `when ${it.when.toISOString()} (07:30 EDT expected)`);
  ok(it.coords && it.coords[0] === 43.64468 && it.coords[1] === -79.52345, `coords ${it.coords}`);
  ok(it.media.images.length === 1, 'image missing');
  ok(it.media.links.some((l) => l.uri === 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'full link (from facet) missing — truncated text was used');
});
await test('live post (YouTube) → embeddable stream', () => {
  const it = Core.toItem(livePost);
  ok(it.kind === 'live', `kind ${it.kind}`);
  ok(it.stream.kind === 'embed' && it.stream.host === 'YouTube', JSON.stringify(it.stream));
  ok(it.stream.embed.startsWith('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'), it.stream.embed);
});
await test('live post (Twitch) embeds with this site as parent', () => {
  const it = Core.toItem(twitchPost);
  ok(it.stream?.embed?.includes('parent=bikelanewatch.example'), it.stream?.embed);
});
await test('stream link detection across platforms', () => {
  const expect = {
    'https://youtu.be/dQw4w9WgXcQ': 'embed', 'https://m.youtube.com/watch?v=dQw4w9WgXcQ': 'embed', 'https://kick.com/abc_def': 'embed',
    'https://www.instagram.com/someone/live/': 'link', 'https://www.tiktok.com/@x/live': 'link', 'https://www.youtube.com/@chan/live': 'link',
  };
  for (const [u, kind] of Object.entries(expect)) ok(Core.streamInfo(u)?.kind === kind, `${u} → ${Core.streamInfo(u)?.kind}`);
  ok(Core.streamInfo('https://example.com/x') === null, 'unknown host should not be a stream');
});
await test('dangerous links and markup are neutralised', () => {
  ok(Core.safeUrl('javascript:alert(1)') === null, 'javascript: URL allowed');
  ok(Core.safeUrl('data:text/html,hi') === null, 'data: URL allowed');
  ok(Core.streamInfo('javascript:alert(1)') === null, 'javascript: stream allowed');
  ok(!/[<>"]/.test(Core.esc('<img src=x onerror="1">')), 'esc() left markup');
});
await test('hashtag matching is exact', () => {
  ok(Core.hasTag(reportPost, TAG.toLowerCase()), 'own tag not found');
  const other = { record: { text: `#${TAG}ers unrelated`, facets: [] } };
  ok(!Core.hasTag(other, TAG.toLowerCase()), 'matched a longer hashtag');
});
await test('Toronto time across daylight saving', () => {
  ok(Core.torontoToDate('2026-07-01', '12:00').toISOString() === '2026-07-01T16:00:00.000Z', 'summer');
  ok(Core.torontoToDate('2026-12-01', '12:00').toISOString() === '2026-12-01T17:00:00.000Z', 'winter');
});
await test('GPS outside Toronto is ignored', () => {
  ok(!Core.parseFields('Where: somewhere\nGPS: 45.50170,-73.56730').coords, 'Montreal coordinates accepted');
});

// ── basemap.js: offline geocoding ──
const KNOWN = [
  ['Bloor St W', 'Spadina Ave', [43.6667, -79.4038]],
  ['Yonge St', 'Davisville Ave', [43.6981, -79.3968]],
  ['University Ave', 'College St', [43.6598, -79.3904]],
  ['Bloor', 'Islington', [43.6449, -79.5236]],
  ['Queen St W', 'Spadina', [43.6487, -79.3963]],
  ["Queen's Park", 'Hoskin Ave', [43.6650, -79.3940]],
];
await test('intersections resolve offline to the right place (±75 m)', async () => {
  for (const [a, b, want] of KNOWN) {
    const got = await VM.findIntersection(a, b);
    ok(got && near(got, want, 75), `${a} & ${b} → ${got ? got.map((v) => v.toFixed(5)) : 'null'}`);
  }
  ok((await VM.findIntersection('Foo St', 'Bar Ave')) === null, 'nonsense street resolved');
});
await test('every ACTIVE_WORKS entry can be placed on the map', async () => {
  for (const w of C.ACTIVE_WORKS || []) {
    const pts = await VM.streetBetween(w.street, w.from, w.to);
    ok(pts && pts.length >= 2, `can't find ${w.street} between ${w.from} and ${w.to} — check spelling against City street names`);
    const km = lineKm(pts);
    ok(km > 0.05 && km < 15, `${w.street} ${w.from}→${w.to} is ${km.toFixed(2)} km — wrong cross street?`);
    console.log(`  · works: ${w.street} ${w.from} → ${w.to}: ${km.toFixed(2)} km, ${pts.length} points`);
    if (w.end && !/^\d{4}-\d{2}-\d{2}$/.test(w.end)) throw new Error(`end date "${w.end}" must be YYYY-MM-DD`);
  }
});

// ── Files & budgets ──
const gz = (f) => zlib.gzipSync(fs.readFileSync(path.join(SITE, f)), { level: 9 }).length / 1024;
await test('basemap and camera data present and within size budget', () => {
  const core = gz('map/core.json'); const streets = gz('map/streets.json');
  ok(core < 120, `map/core.json ${core.toFixed(0)} KB gzipped (budget 120)`);
  ok(streets < 220, `map/streets.json ${streets.toFixed(0)} KB gzipped (budget 220)`);
  const cams = JSON.parse(read('cameras.json')).cameras.length;
  ok(cams > 300, `only ${cams} cameras`);
  console.log(`  · basemap ${core.toFixed(0)} + ${streets.toFixed(0)} KB gzipped, ${cams} cameras`);
});
const html = read('index.html');
await test('every local file referenced by index.html exists', () => {
  const refs = [...html.matchAll(/(?:src|href)="([^"#:]+?)(?:\?[^"]*)?"/g)].map((m) => m[1]).filter((r) => r && !r.startsWith('//'));
  const missing = refs.filter((r) => !fs.existsSync(path.join(SITE, r)));
  ok(!missing.length, `missing: ${missing.join(', ')}`);
});
await test('no inline scripts or event handlers (the CSP would block them)', () => {
  ok(!/<script(?![^>]*\ssrc=)[^>]*>/i.test(html), 'inline <script> in index.html');
  for (const f of ['index.html', 'app.js', 'core.js', 'basemap.js']) ok(!/\son[a-z]+\s*=\s*["']/i.test(read(f)), `inline on…= handler in ${f}`);
});
await test('Content-Security-Policy allows every service the code uses', () => {
  const csp = (html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/) || [])[1] || '';
  const dir = (name) => (csp.match(new RegExp(`${name}([^;]*)`)) || [])[1] || '';
  const need = {
    'connect-src': ['https://api.bsky.app', 'https://public.api.bsky.app', 'https://nominatim.openstreetmap.org'],
    'img-src': ['https://cdn.bsky.app', 'https://video.bsky.app', 'https://i.ytimg.com', 'https://static-cdn.jtvnw.net', 'https://opendata.toronto.ca'],
    'frame-src': ['https://www.youtube-nocookie.com', 'https://player.twitch.tv', 'https://player.kick.com'],
  };
  for (const [d, hosts] of Object.entries(need)) for (const h of hosts) ok(dir(d).includes(h), `${d} is missing ${h}`);
  const code = read('app.js') + read('core.js') + read('basemap.js');
  for (const h of ['api.bsky.app', 'nominatim.openstreetmap.org', 'youtube-nocookie.com', 'player.twitch.tv', 'opendata.toronto.ca']) ok(code.includes(h), `expected ${h} in code (update this check if removed)`);
});

// ── Configuration ──
await test('configuration is valid', () => {
  ok(/^[A-Za-z0-9_]+$/.test(C.HASHTAG), `HASHTAG "${C.HASHTAG}" must be letters/numbers only, no #`);
  ok(!('MODERATORS' in C), 'MODERATORS was renamed to TRUSTED_SOURCES: move the handles there');
  for (const h of C.TRUSTED_SOURCES) ok(/^@?[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(h), `trusted source "${h}" doesn't look like a Bluesky handle`);
  if (C.TIPS_EMAIL) ok(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(C.TIPS_EMAIL), `TIPS_EMAIL "${C.TIPS_EMAIL}" is not an email`);
  if (C.SITE_URL) ok(/^https:\/\/.+\/$/.test(C.SITE_URL), `SITE_URL must start with https:// and end with /`);
});
if (!C.TRUSTED_SOURCES.length) {
  const msg = 'TRUSTED_SOURCES is empty: nothing can ever show as verified.';
  if (RELEASE && !ALLOW_NO_SOURCES) results.push([false, 'trusted sources configured', `${msg} (add handles, or pass --allow-no-trusted-sources for a soft launch)`]);
  else warn(msg);
}
if (!C.SITE_URL) warn('SITE_URL is empty: link previews (og:image) need your absolute address.');
if (!C.TIPS_EMAIL) warn('TIPS_EMAIL is empty: people without Bluesky have no way to send a tip.');

// ── Report ──
let failed = 0;
for (const [pass, name, err] of results) {
  console.log(`${pass ? '✓' : '✗'} ${name}${pass ? '' : `\n    → ${err}`}`);
  if (!pass) failed++;
}
for (const w of warnings) console.log(`! ${w}`);
console.log(`\n${results.length - failed}/${results.length} checks passed${warnings.length ? `, ${warnings.length} warning(s)` : ''}.`);
process.exit(failed ? 1 : 0);
