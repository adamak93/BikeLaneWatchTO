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
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { ROOT, SITE, loadSite } from './site.mjs';
import { writeEventIndex, writeMapLayers } from './build-content.mjs';

const DIST = path.join(ROOT, 'dist');

try {
  execFileSync(process.execPath, [path.join(ROOT, 'tools', 'check.mjs'), '--release', ...process.argv.slice(2)], { stdio: 'inherit' });
} catch {
  console.error('\nRelease stopped: fix the failed checks above.');
  process.exit(1);
}

fs.rmSync(DIST, { recursive: true, force: true });
fs.cpSync(SITE, DIST, { recursive: true, filter: (src) => !path.basename(src).startsWith('.') });
// Files a static host can't make for us: the event list, and the lanes and removal work placed on the streets
writeEventIndex(DIST);
await writeMapLayers(DIST); // tools/check.mjs (run above) already failed on any row that can't be placed

const hash = (...files) => {
  const h = crypto.createHash('sha256');
  for (const f of files) h.update(fs.readFileSync(path.join(DIST, f)));
  return h.digest('hex').slice(0, 10);
};
const edit = (file, fn) => fs.writeFileSync(path.join(DIST, file), fn(fs.readFileSync(path.join(DIST, file), 'utf8')));

// Basemap version lives inside js/map/view.js, so stamp it before hashing the scripts
const mapV = hash('basemap/core.json', 'basemap/streets.json');
edit('js/map/view.js', (s) => s.replace(/const BASEMAP_VERSION = '[^']*';/, `const BASEMAP_VERSION = '${mapV}';`));

const { CONFIG } = await loadSite('config.js', DIST);
const SITE_URL = CONFIG.SITE_URL;

// One version for all the scripts (and the content files they load), stamped on every import, so a
// change anywhere reaches browsers together. The content files are fetched unversioned and revalidated.
const scripts = ['config.js', ...fs.readdirSync(path.join(DIST, 'js'), { recursive: true }).map((f) => `js/${String(f).replaceAll('\\', '/')}`).filter((f) => f.endsWith('.js'))];
const jsV = hash(...scripts);
for (const f of scripts) edit(f, (s) => s.replace(/(\bfrom\s*|\bimport\s*\(\s*)(['"])(\.{1,2}\/[^'"?]+\.js)\2/g, `$1$2$3?v=${jsV}$2`));
const styles = fs.readdirSync(path.join(DIST, 'css')).map((f) => `css/${f}`);

edit('index.html', (html) => {
  for (const [f, v] of [...styles.map((f) => [f, hash(f)]), ['js/main.js', jsV]]) {
    const re = new RegExp(`((?:src|href)=")/${f.replace(/[./]/g, '\\$&')}(?:\\?v=[^"]*)?"`, 'g');
    if (!re.test(html)) throw new Error(`index.html no longer references /${f}`);
    html = html.replace(re, `$1/${f}?v=${v}"`);
  }
  // Link previews need an absolute image URL. (No og:url or canonical: the same index.html answers
  // /, /map and /info, so a fixed one would tell search engines and social sites they're all /.)
  if (SITE_URL) html = html.replace('<meta property="og:image" content="/og.jpg">', `<meta property="og:image" content="${new URL('og.jpg', SITE_URL)}?v=${hash('og.jpg')}">`);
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
