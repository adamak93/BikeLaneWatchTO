// Checks on the production build in dist/. Run by `npm run check` (and so by CI), after `vite build`.
//   • size budgets for the JavaScript and the basemap
//   • the security policy is in the page and allows every outside service the code calls
//   • no inline scripts or on…= event handlers (the security policy would block them)
//   • the info tab content is valid (the build would have failed otherwise) and SITE_URL looks right
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { config } from '../src/shared/config.ts';
import { loadContent } from './content/load.ts';
import { POLICY } from './security-policy.ts';

// Gzipped JavaScript the browser downloads. React alone is about 60 KB of this. If a change needs
// more, raise it in the PR and say why: phones on mobile data are the main audience.
const JS_BUDGET_KB = 110;
// The basemap (v1's budgets): the core map draws first, local streets load after it.
const MAP_BUDGET_KB = { 'core.json': 120, 'streets.json': 220 };
// Outside services the code calls, and the policy directive each needs. If one is removed from
// the code, remove it here and from scripts/security-policy.ts too.
const SERVICES: [directive: string, origin: string][] = [
  ['connect-src', 'https://api.bsky.app'],
  ['connect-src', 'https://public.api.bsky.app'],
  ['connect-src', 'https://nominatim.openstreetmap.org'],
];
// Hosts whose URLs arrive in data (Bluesky's image links), so they aren't in the code itself.
const DATA_HOSTS: [directive: string, origin: string][] = [['img-src', 'https://cdn.bsky.app']];

const CLIENT = path.join(import.meta.dirname, '..', 'dist', 'client');
const problems: string[] = [];
const kb = (buf: Buffer) => zlib.gzipSync(buf, { level: 9 }).length / 1024;

if (!fs.existsSync(CLIENT)) {
  console.error('No build found in dist/client. Run `npm run build` first.');
  process.exit(1);
}

// ── Budgets ──
const assets = path.join(CLIENT, 'assets');
const jsFiles = fs.readdirSync(assets).filter((f) => f.endsWith('.js'));
const js = jsFiles.map((f) => fs.readFileSync(path.join(assets, f)));
const jsKb = js.reduce((sum, b) => sum + kb(b), 0);
console.log(`JavaScript: ${jsKb.toFixed(1)} KB gzipped (budget ${JS_BUDGET_KB} KB)`);
if (jsKb > JS_BUDGET_KB)
  problems.push(`JavaScript is ${(jsKb - JS_BUDGET_KB).toFixed(1)} KB over its budget`);

for (const [file, budget] of Object.entries(MAP_BUDGET_KB)) {
  const size = kb(fs.readFileSync(path.join(CLIENT, 'map', file)));
  console.log(`map/${file}: ${size.toFixed(0)} KB gzipped (budget ${budget} KB)`);
  if (size > budget) problems.push(`map/${file} is over its ${budget} KB budget`);
}

// ── Security policy ──
const html = fs.readFileSync(path.join(CLIENT, 'index.html'), 'utf8');
const csp = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)?.[1] ?? '';
if (!csp) problems.push('index.html has no Content-Security-Policy');
const code = js.map((b) => b.toString('utf8')).join('\n');
for (const [directive, origin] of DATA_HOSTS) {
  if (!POLICY[directive]?.includes(origin))
    problems.push(`the security policy's ${directive} is missing ${origin}`);
}
for (const [directive, origin] of SERVICES) {
  if (!POLICY[directive]?.includes(origin))
    problems.push(`the security policy's ${directive} is missing ${origin}`);
  if (!code.includes(origin.replace('https://', ''))) {
    problems.push(
      `${origin} is no longer in the code: remove it from SERVICES here and from scripts/security-policy.ts`,
    );
  }
}
// Any other outside origin the code fetches must be allowed too.
for (const [, origin] of code.matchAll(/fetch\(\s*[`'"](https:\/\/[^/`'"$]+)/g)) {
  if (!POLICY['connect-src']?.includes(origin!))
    problems.push(`the code fetches ${origin}, which connect-src doesn't allow`);
}

// ── No inline scripts or handlers ──
if (/<script(?![^>]*\ssrc=)[^>]*>/i.test(html)) problems.push('index.html has an inline <script>');
if (/\son[a-z]+\s*=\s*["']/i.test(html))
  problems.push('index.html has an inline on…= event handler');

// ── Configuration ──
if (!/^[A-Za-z0-9_]+$/.test(config.HASHTAG))
  problems.push(`HASHTAG "${config.HASHTAG}" must be letters and numbers only, no #`);
for (const h of config.TRUSTED_SOURCES) {
  if (!/^@?[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(h))
    problems.push(`trusted source "${h}" doesn't look like a Bluesky handle`);
}
if (config.SITE_URL && !/^https:\/\/.+\/$/.test(config.SITE_URL))
  problems.push('SITE_URL must start with https:// and end with /');
if (config.TIPS_EMAIL && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(config.TIPS_EMAIL))
  problems.push(`TIPS_EMAIL "${config.TIPS_EMAIL}" is not an email address`);
if (!config.TRUSTED_SOURCES.length)
  console.warn('! TRUSTED_SOURCES is empty: no report can ever show as confirmed.');
if (!config.SITE_URL)
  console.warn(
    '! SITE_URL is empty: link previews use a relative image path that most social sites ignore.',
  );

// ── Content freshness: hand-entered works should be re-confirmed regularly ──
const STALE_DAYS = 14;
for (const w of loadContent().works) {
  const days = (Date.now() - Date.parse(w.confirmed)) / 864e5;
  if (days > STALE_DAYS) {
    console.warn(
      `! content/works/${w.name}.md was last confirmed ${Math.floor(days)} days ago: check it and update "confirmed"`,
    );
  }
}

if (problems.length) {
  console.error(`\n✗ Build checks failed:\n${problems.map((p) => `  • ${p}`).join('\n')}`);
  process.exit(1);
}
console.log('✓ Build checks passed');
