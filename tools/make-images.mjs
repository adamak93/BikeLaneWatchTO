#!/usr/bin/env node
// Renders public/og.jpg (link-preview card) and the PNG app icons with headless Chrome.
// The preview's map is drawn from the real basemap + CONFIG.ACTIVE_WORKS, so re-run this after changing either.
//   npm run images                    (or: node tools/make-images.mjs; set CHROME=/path/to/chrome if it isn't found)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runnerImport } from 'vite';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(ROOT, 'public');
const rel = (p) => path.relative(ROOT, p);

const CHROME = process.env.CHROME || [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
].find((p) => fs.existsSync(p));
if (!CHROME) { console.error('Chrome/Chromium not found. Set CHROME=/path/to/chrome.'); process.exit(1); }

// ── The app's own config and map code (TypeScript, loaded through Vite) ──
// The map code fetches its data with site paths ('/basemap/core.json'); answer those from public/.
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  if (typeof url === 'string' && url.startsWith('/')) {
    const file = path.join(PUBLIC, url.split('?')[0]);
    const ok = fs.existsSync(file);
    return { ok, status: ok ? 200 : 404, json: async () => JSON.parse(fs.readFileSync(file, 'utf8')) };
  }
  return realFetch(url, init);
};
const load = async (file) => (await runnerImport(path.join(ROOT, file), { configFile: false, logLevel: 'error' })).module;
const { CONFIG: C } = await load('src/constants/config.ts');
const VM = await load('src/lib/vector-map/index.ts');
await VM.loadBasemap('/basemap/');
const core = JSON.parse(fs.readFileSync(path.join(PUBLIC, 'basemap', 'core.json'), 'utf8'));

const pathOf = (flat, start = 1) => { let d = `M${flat[start]} ${flat[start + 1]}l`; for (let i = start + 2; i < flat.length; i += 2) d += `${flat[i]} ${flat[i + 1]} `; return d; };
const linesOf = (cls) => (core.lines[cls] || []).filter((l) => l.length >= 5).map((l) => pathOf(l)).join('');
const works = [];
for (const w of C.ACTIVE_WORKS || []) {
  const pts = await VM.streetBetween(w.street, w.from, w.to);
  if (pts) works.push(`M${pts.map(([la, ln]) => VM.project(la, ln).map((v) => v.toFixed(1)).join(' ')).join('L')}`);
  else console.warn(`! can't place ${w.street} (${w.from} → ${w.to}); left off the preview`);
}
// Frame: west Etobicoke to just past Yonge, so the Etobicoke works sit clear of the text fade
const [x0, y0] = VM.project(43.735, -79.625);
const [x1, y1] = VM.project(43.575, -79.360);
const mapSvg = `<svg viewBox="${x0} ${y0} ${x1 - x0} ${y1 - y0}" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
  <style>path{fill:none;vector-effect:non-scaling-stroke;stroke-linecap:round;stroke-linejoin:round}</style>
  <path d="${core.water.lake.map((f) => `${pathOf(f, 0)}Z`).join('')}" style="fill:#0c2134"/>
  <path d="${core.water.islands.filter((f) => f.length >= 8).map((f) => `${pathOf(f, 0)}Z`).join('')}" style="fill:#121815;stroke:#1e4669;stroke-width:1"/>
  <path d="${linesOf('c')}" style="stroke:#2a332e;stroke-width:1"/>
  <path d="${linesOf('m')}" style="stroke:#3d4842;stroke-width:1.6"/>
  <path d="${linesOf('a')}" style="stroke:#55625a;stroke-width:2.2"/>
  <path d="${linesOf('x')}" style="stroke:#8b7650;stroke-width:3"/>
  <path d="${linesOf('b')}" style="stroke:#2b9a5d;stroke-width:1.6"/>
  <!-- the lanes at risk, in the dark map's --map-threat (src/styles/base.css), with a glow under the line -->
  <path d="${linesOf('t')}" style="stroke:#ff4d4f;stroke-width:22;opacity:.22"/>
  <path d="${linesOf('t')}" style="stroke:#ff4d4f;stroke-width:7"/>
  ${works.map((d) => `<path d="${d}" style="stroke:#1a1a1a;stroke-width:20"/><path d="${d}" style="stroke:#ffc61a;stroke-width:13;stroke-dasharray:14 10;stroke-linecap:butt"/>`).join('')}
</svg>`;
const icon = fs.readFileSync(path.join(PUBLIC, 'icon.svg'), 'utf8');
const firstWork = (C.ACTIVE_WORKS || [])[0];

const ogHtml = `<!doctype html><meta charset="utf-8"><style>
  *{box-sizing:border-box;margin:0} html,body{width:1200px;height:630px;overflow:hidden;background:#0e1310;font-family:-apple-system,system-ui,"Segoe UI",sans-serif;color:#e8eee9}
  .map{position:absolute;inset:0 0 0 470px} .map svg{width:100%;height:100%}
  .fade{position:absolute;inset:0 0 0 470px;background:linear-gradient(90deg,#0e1310 0,rgba(14,19,16,0) 160px)}
  .text{position:absolute;left:64px;top:64px;bottom:64px;width:560px;display:flex;flex-direction:column}
  .brand{display:flex;align-items:center;gap:14px;font-weight:800;font-size:30px} .brand svg{width:52px;height:52px}
  h1{font-size:68px;line-height:1.02;letter-spacing:-.03em;font-weight:900;margin-top:58px}
  h1 span{color:#3fe28b}
  p{font-size:27px;line-height:1.35;color:#a6b1aa;margin-top:22px;max-width:470px}
  .pill{margin-top:auto;align-self:flex-start;background:#ffc61a;color:#1a1a1a;font-weight:800;font-size:24px;padding:10px 18px;border-radius:999px}
</style>
<div class="map">${mapSvg}</div><div class="fade"></div>
<div class="text">
  <div class="brand">${icon}${C.SITE_NAME}</div>
  <h1>Where are the<br>bike lane crews? <span>Show up.</span></h1>
  <p>Verified live map, livestreams, traffic cameras and know-your-rights for Toronto.</p>
  ${firstWork ? `<div class="pill">🚧 Removal underway: ${firstWork.street}</div>` : ''}
</div>`;

// Square icons: full-bleed background (iOS/Android round the corners themselves)
const iconSquare = (scale) => `<!doctype html><style>html,body{margin:0;width:512px;height:512px;background:#0f7b45;overflow:hidden}
  svg{position:absolute;left:50%;top:50%;width:${512 * scale}px;height:${512 * scale}px;transform:translate(-50%,-50%)}</style>
  ${icon.replace('<rect width="64" height="64" rx="14" fill="#0f7b45"/>', '')}`;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'blw-images-'));
function shoot(html, out, w, h) {
  const file = path.join(tmp, `${path.basename(out)}.html`);
  fs.writeFileSync(file, html);
  const started = Date.now() - 1000;
  try {
    execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1', `--user-data-dir=${path.join(tmp, 'profile')}`,
      `--window-size=${w},${h}`, `--screenshot=${out}`, pathToFileURL(file).href], { stdio: 'ignore', timeout: 60000 });
  } catch (e) {
    // Headless Chrome on macOS often crashes during shutdown *after* writing the screenshot.
    if (!fs.existsSync(out) || fs.statSync(out).mtimeMs < started) throw e;
  }
  if (out.startsWith(PUBLIC)) console.log(`wrote ${rel(out)}`);
}
shoot(ogHtml, path.join(tmp, 'og.png'), 1200, 630);
try { // JPEG is ~4x smaller for this image; every social site accepts it
  execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '82', path.join(tmp, 'og.png'), '--out', path.join(PUBLIC, 'og.jpg')], { stdio: 'ignore' });
} catch { fs.copyFileSync(path.join(tmp, 'og.png'), path.join(PUBLIC, 'og.jpg')); /* no sips: a PNG named .jpg still renders, just larger */ }
console.log(`wrote ${rel(path.join(PUBLIC, 'og.jpg'))}`);
shoot(iconSquare(0.86), path.join(PUBLIC, 'icon-512.png'), 512, 512);
shoot(iconSquare(0.62), path.join(PUBLIC, 'icon-maskable-512.png'), 512, 512); // content inside the maskable safe zone
// Smaller sizes: downscale with macOS `sips`, or render again at that size
for (const [name, size] of [['icon-192.png', 192], ['apple-touch-icon.png', 180]]) {
  const out = path.join(PUBLIC, name);
  try { execFileSync('sips', ['-z', String(size), String(size), path.join(PUBLIC, 'icon-512.png'), '--out', out], { stdio: 'ignore' }); console.log(`wrote ${rel(out)}`); }
  catch { shoot(iconSquare(0.86).replaceAll('512px', `${size}px`), out, size, size); }
}
fs.rmSync(tmp, { recursive: true, force: true });
