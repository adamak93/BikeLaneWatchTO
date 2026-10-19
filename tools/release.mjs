#!/usr/bin/env node
// Builds the deployable site into dist/:
//   1. runs tools/check.mjs --release (stops on any failure)
//   2. copies site/ → dist/
//   3. stamps every asset URL with a content hash (?v=…) so browsers never run stale code
//   4. writes absolute link-preview URLs from SITE_URL
//   node tools/release.mjs [--allow-no-trusted-sources]
// Upload dist/ to Netlify, Cloudflare Pages, GitHub Pages or any static host.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = path.join(ROOT, 'site');
const DIST = path.join(ROOT, 'dist');

try {
  execFileSync(process.execPath, [path.join(ROOT, 'tools', 'check.mjs'), '--release', ...process.argv.slice(2)], { stdio: 'inherit' });
} catch {
  console.error('\nRelease stopped: fix the failed checks above.');
  process.exit(1);
}

fs.rmSync(DIST, { recursive: true, force: true });
fs.cpSync(SITE, DIST, { recursive: true, filter: (src) => !path.basename(src).startsWith('.') });

const hash = (...files) => {
  const h = crypto.createHash('sha256');
  for (const f of files) h.update(fs.readFileSync(path.join(DIST, f)));
  return h.digest('hex').slice(0, 10);
};
const edit = (file, fn) => fs.writeFileSync(path.join(DIST, file), fn(fs.readFileSync(path.join(DIST, file), 'utf8')));

// Basemap version lives inside app.js, so stamp it before hashing app.js
const mapV = hash('map/core.json', 'map/streets.json');
edit('app.js', (s) => s.replace(/const BASEMAP_VERSION = '[^']*';/, `const BASEMAP_VERSION = '${mapV}';`));

const ctx = vm.createContext({ window: {} });
vm.runInContext(fs.readFileSync(path.join(DIST, 'config.js'), 'utf8'), ctx);
const SITE_URL = ctx.window.SITE_CONFIG.SITE_URL;

edit('index.html', (html) => {
  for (const f of ['styles.css', 'config.js', 'core.js', 'bsky.js', 'cameras.js', 'basemap.js', 'app.js']) {
    const re = new RegExp(`((?:src|href)=")${f.replace('.', '\\.')}(?:\\?v=[^"]*)?"`, 'g');
    if (!re.test(html)) throw new Error(`index.html no longer references ${f}`);
    html = html.replace(re, `$1${f}?v=${hash(f)}"`);
  }
  if (SITE_URL) {
    html = html.replace('<meta property="og:image" content="og.jpg">', `<meta property="og:image" content="${new URL('og.jpg', SITE_URL)}?v=${hash('og.jpg')}">`)
      .replace('<meta property="og:url" content="">', `<meta property="og:url" content="${SITE_URL}">`)
      .replace('<link rel="canonical" href="">', `<link rel="canonical" href="${SITE_URL}">`);
  } else {
    html = html.replace('  <meta property="og:url" content="">\n', '').replace('  <link rel="canonical" href="">\n', '');
  }
  return html;
});

// Summary
let raw = 0; let gz = 0; const rows = [];
for (const f of fs.readdirSync(DIST, { recursive: true })) {
  const p = path.join(DIST, f);
  if (!fs.statSync(p).isFile()) continue;
  const buf = fs.readFileSync(p);
  const g = /\.(png|jpg|webp)$/.test(f) ? buf.length : zlib.gzipSync(buf).length;
  raw += buf.length; gz += g; rows.push([f, g]);
}
rows.sort((a, b) => b[1] - a[1]);
console.log(`\nBuilt dist/ (${rows.length} files, ${(gz / 1024).toFixed(0)} KB over the wire, ${(raw / 1024).toFixed(0)} KB on disk)`);
for (const [f, g] of rows.slice(0, 6)) console.log(`  ${(g / 1024).toFixed(0).padStart(5)} KB  ${f}`);
if (!SITE_URL) console.log('\n! SITE_URL is empty, so link previews use a relative image path that most social sites ignore.');
console.log('\nDeploy: upload the dist/ folder (Netlify Drop, Cloudflare Pages, or GitHub Pages).');
