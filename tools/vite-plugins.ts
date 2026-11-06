/* Small Vite plugins and helpers used by vite.config.ts. */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';
import { CONFIG } from '../src/config.ts';
import * as Permits from '../src/worker/permits.ts';

const ROOT = path.resolve(import.meta.dirname, '..');

/** A short hash of the basemap files, added to their URLs so browsers fetch new map data when it changes. */
export function basemapVersion() {
  const h = crypto.createHash('sha256');
  for (const f of ['core.json', 'streets.json'])
    h.update(fs.readFileSync(path.join(ROOT, 'public', 'basemap', f)));
  return h.digest('hex').slice(0, 10);
}

/**
 * Link previews need an absolute image URL. With SITE_URL set in src/config.ts, the build writes one.
 * (No og:url or canonical: the same index.html answers /, /map and /info.)
 */
export function siteMeta(): Plugin {
  return {
    name: 'site-meta',
    apply: 'build',
    transformIndexHtml(html) {
      if (!CONFIG.SITE_URL) {
        this.warn(
          'SITE_URL is empty in src/config.ts, so link previews use a relative image path that most social sites ignore.',
        );
        return html;
      }
      const og = fs.readFileSync(path.join(ROOT, 'public', 'og.jpg'));
      const v = crypto.createHash('sha256').update(og).digest('hex').slice(0, 10);
      return html.replace(
        '<meta property="og:image" content="/og.jpg" />',
        `<meta property="og:image" content="${new URL('og.jpg', CONFIG.SITE_URL)}?v=${v}" />`,
      );
    },
  };
}

/**
 * `npm run dev:permits`: answers /api/status with the City's live permits, run through the Worker's
 * own code, so removal work and City work show as on the live site without running the Worker.
 * Reports (bluesky: null) fall back to reading Bluesky in the browser, as they do without a Worker.
 */
export function devPermits(): Plugin {
  let cache: { at: number; body: string } | null = null;
  let seen: Permits.Seen = {};
  async function status() {
    if (cache && Date.now() - cache.at < 15 * 60e3) return cache.body;
    const res = await fetch(Permits.FEED_URL, { signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw new Error(`road restrictions: HTTP ${res.status}`);
    const r = Permits.update(await res.text(), seen);
    seen = r.seen;
    const now = new Date().toISOString();
    const body = JSON.stringify({ v: 1, generated: now, bluesky: null, permits: { checked: now, changed: now, data: { works: r.works, review: r.review, cityWork: r.cityWork } }, errors: {} });
    console.log(`  permits: ${r.works.length} removal, ${r.cityWork.length} other City work (from the City's live feed)`);
    cache = { at: Date.now(), body };
    return body;
  }
  return {
    name: 'dev-permits',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/status', (_req, res) => {
        status().then(
          (body) => res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' }).end(body),
          (e: Error) => res.writeHead(502, { 'content-type': 'text/plain' }).end(e.message),
        );
      });
    },
  };
} // prettier-ignore
