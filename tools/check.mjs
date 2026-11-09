#!/usr/bin/env node
// Pre-deploy checks. Runs the site's own modules (js/shared, the map, the content parser) under Node (no dependencies).
//   node tools/check.mjs              # development: problems that would mislead visitors fail; setup gaps warn
//   node tools/check.mjs --release    # also fails on setup gaps (no trusted sources) — used by tools/release.mjs
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { SITE, loadSite, siteFiles } from './site.mjs';
import * as ContentIndex from './build-content.mjs';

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

// ── Load the site's modules ──
globalThis.location = { hostname: 'bikelanewatch.example' }; // core.js uses it as the Twitch embed parent
const Core = await loadSite('js/shared/core.js');
const { CONFIG: C } = await loadSite('config.js');
const { default: VM } = await loadSite('js/map/vector-map.js');
VM.load('/basemap/');
const Markdown = await loadSite('js/content/markdown.js');
const Paths = await loadSite('js/lib/paths.js');
const JS_FILES = ['config.js', ...siteFiles('js', '.js')];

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

// ── js/shared/core.js ──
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

// ── js/map/vector-map.js: offline geocoding ──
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
// content/map/lanes.yml and removal-work.yml, placed on the streets as at deploy (tools/build-content.mjs)
const MapData = await ContentIndex.mapLayers(SITE);
const LANES = MapData.layers.lanes;
await test('lanes and removal work (content/map/*.yml): every row can be placed on the map', () => {
  ok(!MapData.problems.length, MapData.problems.join('\n      '));
  ok(LANES.some((l) => l.status === 'at-risk' || l.status === 'removed'), 'no lanes at all in content/map/lanes.yml');
  for (const l of [...LANES, ...MapData.layers.removalWork]) {
    const km = l.lines.reduce((sum, line) => sum + lineKm(line), 0);
    ok(km > 0.05 && km < 15, `${l.street} ${l.from ? `${l.from} → ${l.to}` : '(whole street)'} is ${km.toFixed(2)} km. Wrong cross street?`);
    console.log(`  · ${l.status || 'works'}: ${l.street} ${l.from ? `${l.from} → ${l.to}` : '(whole street)'}: ${km.toFixed(2)} km`);
  }
});

// ── Bluesky reader (js/shared/bsky.js, shared by the site and the Worker) ──
await test('Bluesky reader: a report reposted by a trusted source comes back verified', async () => {
  const fresh = { ...reportPost, record: { ...reportPost.record, createdAt: new Date().toISOString() } };
  const calls = [];
  const fake = async (url) => {
    const u = new URL(url); const m = u.pathname.split('/').pop(); calls.push(m);
    const body = {
      'app.bsky.actor.getProfiles': { profiles: [{ did: 'did:plc:source1', handle: 'source.bsky.social' }] },
      'app.bsky.feed.searchPosts': { posts: [fresh] },
      'app.bsky.feed.getAuthorFeed': { feed: [{ post: fresh, reason: { $type: 'app.bsky.feed.defs#reasonRepost' } }] },
      'app.bsky.feed.getPosts': { posts: [] },
    }[m];
    return { ok: !!body, status: body ? 200 : 404, json: async () => body };
  };
  const { create } = await loadSite('js/shared/bsky.js');
  const B = create({ ...C, TRUSTED_SOURCES: ['source.bsky.social'] });
  const realFetch = globalThis.fetch;
  globalThis.fetch = fake;
  let sources; let list; let searchFailed;
  try {
    sources = await B.resolveTrustedSources();
    ({ list, searchFailed } = await B.loadItems(sources));
  } finally { globalThis.fetch = realFetch; }
  ok(!searchFailed, 'search reported as failed');
  ok(list.length === 1, `${list.length} items (expected 1)`);
  ok(list[0].verified && list[0].verifiedBy[0] === 'source.bsky.social', `not verified: ${JSON.stringify(list[0].verifiedBy)}`);
  ok(JSON.parse(JSON.stringify(list[0])).when === list[0].when.toISOString(), 'item must survive JSON (the Worker sends it as JSON)');
});

// ── City road restrictions → removal work (worker/permits.js) ──
const Permits = await import(new URL('../worker/permits.js', import.meta.url));
const rec = (o) => ({
  id: 'Tor-X', road: 'Bloor St W', name: '', district: 'ETOBICOKE YORK', latitude: '43.6470', longitude: '-79.5120', planned: 1,
  startTime: String(Date.parse('2026-10-13T04:01:00Z')), endTime: String(Date.parse('2026-11-18T04:59:00Z')), expired: 0,
  contractor: 'Verdi Alliance Civil', description: '', specialEvent: 'No', fromRoad: 'Royal York Rd', toRoad: 'Clissold Rd',
  maxImpact: 'High', geoPolyline: '[-79.510820,43.647480],[-79.511360,43.647360],[-79.511360,43.647360],[-79.512480,43.647120]', ...o,
});
// Same layout as the live feed, including the invalid "\ " escape it has carried.
const feed = (records) => `{"Closure": [${records.map((r) => JSON.stringify(r)).join(',\n')}                ]}`.replace('Water - Sewer', 'Water \\ Sewer');
const records = [
  rec({ id: 'Tor-RD032026-228', description: 'Toronto-TMC: Removal of asphalt and line marking. New asphalt and line configuration works.' }),
  rec({ id: 'Tor-WATER', road: 'Queen St W', description: 'Toronto-TMC: Water - Sewer' }),
  rec({ id: 'Tor-RUN', description: 'Road is temporarily closed due to the Toronto Waterfront Marathon', specialEvent: 'Yes' }),
  rec({ id: 'Tor-UNIV', road: 'University Ave', latitude: '43.6540', longitude: '-79.3884', geoPolyline: '', fromRoad: 'Armoury St', toRoad: 'Dundas St W', description: 'Installation of watermain' }),
  rec({ id: 'Tor-YONGE-N', road: 'Yonge St', latitude: '43.7600', longitude: '-79.4110', geoPolyline: '', description: 'Bike lane removal' }), // Yonge, but north of the lanes
  rec({ id: 'Tor-SMALL', description: 'Sidewalk repair', maxImpact: 'Low' }),
];
await test('City permits: finds the bike lane removal, ignores everything else', () => {
  const now = Date.parse('2026-10-15T12:00:00Z');
  const r = Permits.update(feed(records), {}, now, LANES);
  ok(r.works.length === 1, `${r.works.length} works: ${r.works.map((w) => w.permit)}`);
  const w = r.works[0];
  ok(w.permit === 'Tor-RD032026-228' && w.status === 'active', `${w.permit} ${w.status}`);
  ok(w.title === 'Bloor St W: Royal York Rd to Clissold Rd', w.title);
  ok(w.details.startsWith('Removal of asphalt'), `details "${w.details}" (Toronto-TMC: prefix should be gone)`);
  ok(w.latlngs.length === 3 && w.latlngs[0][0] === 43.64748 && w.latlngs[0][1] === -79.51082, `latlngs ${JSON.stringify(w.latlngs)}`);
  ok(r.review.map((x) => x.permit).join() === 'Tor-UNIV', `review: ${r.review.map((x) => x.permit)} (expected only the University Ave watermain)`);
  ok(r.cityWork.map((x) => x.permit).join() === 'Tor-SMALL,Tor-UNIV', `cityWork: ${r.cityWork.map((x) => x.permit)} (expected the sidewalk repair and the watermain, not the removal, the marathon or other streets)`);
  const afterEnd = Permits.update(feed(records), {}, Date.parse('2026-11-19T00:00:00Z'), LANES);
  ok(afterEnd.cityWork.length === 0, 'City work past its end date should drop off');
  ok(JSON.stringify(Permits.update(feed([...records].reverse()), {}, now, LANES).cityWork) === JSON.stringify(r.cityWork), 'cityWork order must not depend on feed order (or the Worker rewrites KV every run)');
});
await test('City permits: scheduled, then active, then "permit ended" after the City drops it', () => {
  const day = 864e5; const start = Date.parse('2026-10-13T04:01:00Z');
  const first = Permits.update(feed(records), {}, start - 2 * day, LANES);
  ok(first.works[0].status === 'planned', `before start: ${first.works[0].status}`);
  const gone = Permits.update(feed(records.slice(1)), first.seen, start + 10 * day, LANES);
  ok(gone.works.length === 1 && gone.works[0].status === 'ended', `after it left the feed: ${gone.works.map((w) => w.status)}`);
  const later = Permits.update(feed(records.slice(1)), gone.seen, Date.parse('2026-11-18T05:00:00Z') + 61 * day, LANES);
  ok(later.works.length === 0, 'ended permits should drop off after 60 days');
});
await test('City permits: scan stays cheap on a feed the size of the real one (~4 MB)', () => {
  const filler = Array.from({ length: 3000 }, (_, i) => rec({ id: `Tor-F${i}`, road: 'Queen St E', description: 'x'.repeat(900) }));
  const big = feed([...filler.slice(0, 1500), records[0], ...filler.slice(1500)]);
  ok(big.length > 3e6, `fixture only ${(big.length / 1e6).toFixed(1)} MB`);
  const t = performance.now(); const r = Permits.update(big, {}, Date.now(), LANES); const ms = performance.now() - t;
  ok(r.works.length === 1, `${r.works.length} works`);
  ok(ms < 25, `${ms.toFixed(1)} ms — the Workers Free plan allows 10 ms of CPU per timer run`);
  console.log(`  · permit scan over ${(big.length / 1e6).toFixed(1)} MB: ${ms.toFixed(1)} ms`);
});

// ── Files & budgets ──
const gz = (f) => zlib.gzipSync(fs.readFileSync(path.join(SITE, f)), { level: 9 }).length / 1024;
await test('basemap and camera data present and within size budget', () => {
  const core = gz('basemap/core.json'); const streets = gz('basemap/streets.json');
  ok(core < 120, `basemap/core.json ${core.toFixed(0)} KB gzipped (budget 120)`);
  ok(streets < 220, `basemap/streets.json ${streets.toFixed(0)} KB gzipped (budget 220)`);
  const cams = JSON.parse(read('cameras.json')).cameras.length;
  ok(cams > 300, `only ${cams} cameras`);
  console.log(`  · basemap ${core.toFixed(0)} + ${streets.toFixed(0)} KB gzipped, ${cams} cameras`);
});
const html = read('index.html');
await test('every local file referenced by index.html exists', () => {
  const refs = [...html.matchAll(/(?:src|href)="([^"#:]+?)(?:\?[^"]*)?"/g)].map((m) => m[1]).filter((r) => r && !r.startsWith('//'));
  const relative = refs.filter((r) => !r.startsWith('/'));
  ok(!relative.length, `use paths from the site root ("/${relative[0]}"), or they break on /info and /map/…: ${relative.join(', ')}`);
  const missing = refs.filter((r) => !Paths.isPagePath(r) && !fs.existsSync(path.join(SITE, r)));
  ok(!missing.length, `missing: ${missing.join(', ')}`);
});
await test('every module import points at a real file', () => {
  const bad = [];
  for (const f of JS_FILES) {
    for (const [, spec] of read(f).matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*)['"]([^'"]+)['"]/g)) {
      if (!spec.startsWith('.')) { bad.push(`${f}: "${spec}" (only relative imports work without a build step)`); continue; }
      if (!fs.existsSync(path.join(SITE, path.dirname(f), spec))) bad.push(`${f}: "${spec}" doesn't exist`);
    }
  }
  ok(!bad.length, bad.join('\n      '));
});
await test('no inline scripts or event handlers (the CSP would block them)', () => {
  ok(!/<script(?![^>]*\ssrc=)[^>]*>/i.test(html), 'inline <script> in index.html');
  for (const f of ['index.html', ...JS_FILES]) ok(!/\son[a-z]+\s*=\s*["']/i.test(read(f)), `inline on…= handler in ${f}`);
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
  const code = JS_FILES.map(read).join('\n');
  for (const h of ['api.bsky.app', 'nominatim.openstreetmap.org', 'youtube-nocookie.com', 'player.twitch.tv', 'opendata.toronto.ca']) ok(code.includes(h), `expected ${h} in code (update this check if removed)`);
});

// ── Content (content/*.md, rules in CONTENT.md) ──
const mounts = [...html.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<[^>]*\sdata-content="([^"]+)"[^>]*>/g)].map(([tag, file]) => ({ file: `content/${file}`, layout: (tag.match(/data-layout="([^"]+)"/) || [])[1] || 'section' }));
const contentFiles = siteFiles('content', '.md');
// Events are one file each in content/events/, all shown (content/events/index.json lists them at deploy; see js/events.js).
const eventFiles = contentFiles.filter((f) => f.startsWith('content/events/'));
const sections = new Map(); // file → parsed section
await test('every content file follows the rules in CONTENT.md', () => {
  const problems = [];
  for (const f of contentFiles) {
    const r = Markdown.parse(read(f), f);
    sections.set(f, r.section);
    problems.push(...r.problems);
  }
  for (const m of mounts) if (sections.has(m.file)) problems.push(...Markdown.checkLayout(sections.get(m.file), m.layout));
  for (const f of eventFiles) problems.push(...Markdown.checkLayout(sections.get(f), 'event'));
  ok(!problems.length, problems.join('\n      '));
});
await test('every content file is on the page, and every placeholder has a file', () => {
  const placed = new Set(mounts.map((m) => m.file));
  const missing = [...placed].filter((f) => !contentFiles.includes(f));
  const unused = contentFiles.filter((f) => !placed.has(f) && !eventFiles.includes(f));
  ok(!missing.length, `index.html shows ${missing.join(', ')}, which doesn't exist`);
  ok(!unused.length, `${unused.join(', ')} isn't shown anywhere: add <div data-content="${unused[0]?.replace('content/', '')}"></div> to index.html, or delete the file`);
});
await test('links between sections go somewhere', () => {
  const tabs = Object.keys(Paths.TAB_PATHS);
  const ids = new Map();
  for (const [f, s] of sections) {
    if (!s.id) continue;
    ok(!ids.has(s.id), `${f}: id "${s.id}" is already used by ${ids.get(s.id)}`);
    ok(![...tabs, 'cam'].includes(s.id), `${f}: id "${s.id}" is a page name; old #${s.id} links would open that page instead`);
    ids.set(s.id, f);
  }
  const links = [];
  for (const [f, s] of sections) { // every link node, however deeply nested
    JSON.stringify(s.blocks, (k, v) => { if (v?.t === 'link' && v.href.startsWith('#')) links.push([f, v.href]); return v; });
  }
  for (const [f, hash] of links) {
    const to = Paths.pathFromHash(hash);
    ok(to, `${f}: ${hash} isn't a page (use #${tabs.join('/…, #')}/…)`);
    const [page, id] = to.split('#');
    if (id) ok(ids.has(id), `${f}: ${hash} points to a section id that doesn't exist`);
    ok(Paths.isPagePath(page), `${f}: ${hash} isn't a page`);
  }
});

await test('every photo exists and has alt text', () => {
  const photos = mounts.filter((m) => m.layout === 'photo');
  ok(photos.length, 'no photos found (expected the ones on Get involved and Rights & info)');
  for (const m of photos) {
    const s = sections.get(m.file);
    if (!s) continue; // a missing file is reported by the placeholder check
    for (const k of ['image', 'imageSmall']) {
      if (s.meta[k]) ok(fs.existsSync(path.join(SITE, s.meta[k])), `${m.file}: "${k}" is ${s.meta[k]}, but there's no such file in site/media/`);
    }
  }
});
// Photos from phones carry where they were taken (EXIF GPS). On protest photos that can identify people,
// and neither GitHub nor the CMS removes it on upload. Only the GPS part is looked for: the rest is harmless.
function hasGps(buf) {
  const scan = buf.subarray(0, Math.min(buf.length, 256 * 1024));
  for (let at = scan.indexOf('Exif'); at >= 0; at = scan.indexOf('Exif', at + 4)) {
    const t = [at + 6, at + 4].find((i) => /^(II\*\0|MM\0\*)$/.test(scan.toString('latin1', i, i + 4)));
    if (t === undefined) continue;
    const le = scan[t] === 0x49;
    const u16 = (i) => (le ? scan.readUInt16LE(i) : scan.readUInt16BE(i));
    const u32 = (i) => (le ? scan.readUInt32LE(i) : scan.readUInt32BE(i));
    const ifd = t + u32(t + 4);
    if (ifd + 2 > scan.length) continue;
    for (let k = 0, n = u16(ifd); k < n && ifd + 2 + k * 12 + 2 <= scan.length; k++) if (u16(ifd + 2 + k * 12) === 0x8825) return true;
  }
  return false;
}
await test('no photo says where it was taken (GPS location removed)', () => {
  const photos = fs.readdirSync(path.join(SITE, 'media')).filter((f) => /\.(jpe?g|png|webp|heic)$/i.test(f));
  const located = photos.filter((f) => hasGps(fs.readFileSync(path.join(SITE, 'media', f))));
  ok(!located.length, `${located.map((f) => `media/${f}`).join(', ')} still records where it was taken (GPS), which can identify people at a protest. Remove the location and upload it again: on a Mac, open it in Preview → Tools → Show Inspector → ⓘ → GPS → Remove Location Info, then save; on an iPhone, tap Options when sharing and turn off Location`);
  const heic = photos.filter((f) => /\.heic$/i.test(f));
  ok(!heic.length, `${heic.join(', ')}: browsers can't show HEIC photos. Save it as JPEG first`);
});

// The number in "Write this on your arm" is also the first legal help contact. Both are edited by
// hand, so an edit to one (or a tampered edit) would show two different numbers on the same tab.
await test('the number to write on your arm matches Legal help', () => {
  const arm = sections.get('content/info/write-on-your-arm.md');
  const help = sections.get('content/info/legal-help.md');
  if (!arm || !help) return; // a missing file is reported by the placeholder check
  const digits = (s) => String(s || '').replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  const { number, phone } = arm.meta;
  ok(digits(number) === digits(phone), `content/info/write-on-your-arm.md: "number" (${number}) and "phone" (${phone}) are different numbers`);
  const phones = [];
  JSON.stringify(help.blocks, (k, v) => { if (typeof v?.href === 'string' && v.href.startsWith('tel:')) phones.push(digits(v.href)); return v; }); // contact rows and inline links
  ok(phones.includes(digits(phone)), `content/info/write-on-your-arm.md says to call ${number}, but that number isn't in content/info/legal-help.md. If the number changed, change it in both files`);
});

await test('events: every file has a usable name and every map pin can be placed', async () => {
  ok(!fs.existsSync(path.join(SITE, 'content/events/list.txt')), 'content/events/list.txt is no longer used (events show when their file exists): delete it');
  const shown = ContentIndex.eventFiles(SITE); // what content/events/index.json lists at deploy
  for (const name of shown) ok(/^[\w.-]+\.md$/.test(name), `content/events/${name}: use only letters, numbers and dashes in the file name, like 2026-11-27-critical-mass.md`);
  for (const name of shown) {
    const f = `content/events/${name}`;
    const ev = Markdown.eventOf(sections.get(f));
    if (!ev) continue; // incomplete settings are reported by the content check
    if (ev.ends < Date.now()) warn(`${f} ended ${ev.ends.toLocaleDateString('en-CA', { timeZone: 'America/Toronto' })}, so it's hidden. You can delete it.`);
    if (ev.coords) continue;
    const pt = await VM.findIntersection(...ev.at);
    ok(pt, `${f}: can't find "${ev.at.join(' & ')}" on the map. Use the City's street names, like "Walmer Rd & Lowther Ave", or give lat and lng instead`);
    console.log(`  · event pin: ${ev.at.join(' & ')} → ${pt.map((v) => v.toFixed(5)).join(', ')}`);
  }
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
