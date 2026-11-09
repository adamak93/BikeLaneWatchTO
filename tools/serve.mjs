#!/usr/bin/env node
// Zero-dependency local server for development.
//   node tools/serve.mjs              # serve site/ on http://localhost:8000
//   node tools/serve.mjs --dist       # serve the release build in dist/
//   node tools/serve.mjs --host       # also reachable from your phone on the same Wi-Fi
//   node tools/serve.mjs --port 3000  # or PORT=3000
//   node tools/serve.mjs --permits    # also answer /api/status with the City's live permits, run
//                                     # through the Worker's own code (no Worker or Wrangler needed)
// Everything is sent with Cache-Control: no-store, so edits show up on reload.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as Permits from '../worker/permits.js';
import { eventIndex, mapLayers } from './build-content.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const DIR = path.join(ROOT, args.includes('--dist') ? 'dist' : 'site');
const HOST = args.includes('--host') ? '0.0.0.0' : '127.0.0.1';
const pi = args.indexOf('--port');
const PORT = (pi >= 0 && Number(args[pi + 1])) || Number(process.env.PORT) || 8000;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
};

// --permits: /api/status shaped like the Worker's (worker/index.js), with permits only. Reports
// (bluesky: null) fall back to reading Bluesky in the browser, as they do without a Worker.
const PERMITS = args.includes('--permits');
let permitCache = null; // { at, body }
let seen = {};
async function apiStatus() {
  if (permitCache && Date.now() - permitCache.at < 15 * 60e3) return permitCache.body;
  const res = await fetch(Permits.FEED_URL, { signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`road restrictions: HTTP ${res.status}`);
  const r = Permits.update(await res.text(), seen, Date.now(), (await mapLayers(DIR)).layers.lanes);
  seen = r.seen;
  const now = new Date().toISOString();
  const body = JSON.stringify({ v: 1, generated: now, bluesky: null, permits: { checked: now, changed: now, data: { works: r.works, review: r.review, cityWork: r.cityWork } }, errors: {} });
  console.log(`  permits: ${r.works.length} removal, ${r.cityWork.length} other City work (from the City's live feed)`);
  permitCache = { at: Date.now(), body };
  return body;
}

if (!fs.existsSync(DIR)) {
  console.error(`${path.relative(ROOT, DIR)}/ doesn't exist yet. Run \`npm run release\` first (or drop --dist).`);
  process.exit(1);
}

const server = http.createServer((req, res) => {
  let p;
  try { p = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); } catch { res.writeHead(400).end(); return; }
  if (PERMITS && p === '/api/status') {
    apiStatus().then(
      (body) => { console.log(`200 ${req.method} ${req.url}`); res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }).end(body); },
      (e) => { console.log(`502 ${req.method} ${req.url}: ${e.message}`); res.writeHead(502, { 'Content-Type': 'text/plain' }).end(e.message); },
    );
    return;
  }
  // Made at deploy (tools/build-content.mjs); here, made fresh on each request so edits show on reload.
  if (DIR.endsWith(`${path.sep}site`) && (p === '/content/events/index.json' || p === '/content/map/layers.json')) {
    const made = p.endsWith('index.json') ? Promise.resolve(eventIndex(DIR))
      : mapLayers(DIR).then(({ layers, problems }) => { for (const x of problems) console.log(`  ! left out: ${x}`); return JSON.stringify(layers); });
    made.then(
      (body) => { console.log(`200 ${req.method} ${req.url}`); res.writeHead(200, { 'Content-Type': TYPES['.json'], 'Cache-Control': 'no-store' }).end(body); },
      (e) => { console.log(`500 ${req.method} ${req.url}: ${e.message}`); res.writeHead(500, { 'Content-Type': 'text/plain' }).end(e.message); },
    );
    return;
  }
  if (p.endsWith('/')) p += 'index.html';
  let file = path.join(DIR, path.normalize(p));
  if (!file.startsWith(DIR + path.sep)) { res.writeHead(403).end('Forbidden'); return; } // no ../ escapes
  // Like Cloudflare's single-page-app mode (wrangler.jsonc): a page navigation to a path that isn't a
  // file (/map, /info#removals, /cam/123) gets index.html; anything else that's missing is a real 404.
  const navigation = req.headers['sec-fetch-mode'] === 'navigate' || (!req.headers['sec-fetch-mode'] && /text\/html/.test(req.headers.accept || ''));
  fs.stat(file, (err, st) => {
    let status = err || !st.isFile() ? 404 : 200;
    if (status === 404 && navigation && !p.startsWith('/api/')) { file = path.join(DIR, 'index.html'); status = 200; }
    console.log(`${status} ${req.method} ${req.url}`);
    if (status === 404) { res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(file).pipe(res);
  });
});

server.on('error', (e) => {
  console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} is busy. Try: node tools/serve.mjs --port ${PORT + 1}` : e.message);
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  console.log(`Serving ${path.relative(ROOT, DIR)}/\n`);
  console.log(`  Live data:    http://localhost:${PORT}/`);
  console.log(`  Sample data:  http://localhost:${PORT}/?demo`);
  if (PERMITS) console.log(`  City permits: http://localhost:${PORT}/#map (live from the City's feed; the first load takes a few seconds)`);
  if (HOST === '0.0.0.0') {
    const lan = Object.values(os.networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address);
    for (const ip of lan) console.log(`  On your phone: http://${ip}:${PORT}/?demo`);
    console.log('\n  Note: location, share and copy need HTTPS on phones, so they won\'t work over this plain-HTTP address.');
  }
  console.log('\nCtrl+C to stop.');
});
