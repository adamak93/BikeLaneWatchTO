// Loads the site's own ES modules under Node, for tools/check.mjs, tools/release.mjs and tools/make-images.mjs.
//   const { CONFIG } = await loadSite('config.js');
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const SITE = path.join(ROOT, 'site');
export const loadSite = (file, dir = SITE) => import(pathToFileURL(path.join(dir, file)).href);

// The map code fetches its data with site paths ('/basemap/core.json?v=…'); answer those from site/.
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  if (typeof url === 'string' && !/^[a-z]+:/i.test(url)) {
    const file = path.join(SITE, url.split('?')[0]);
    const ok = fs.existsSync(file);
    return { ok, status: ok ? 200 : 404, json: async () => JSON.parse(fs.readFileSync(file, 'utf8')), text: async () => fs.readFileSync(file, 'utf8') };
  }
  return realFetch(url, init);
};

/** Every file under site/<dir> with one of these extensions, as paths relative to site/ with forward slashes. */
export const siteFiles = (dir, ext) => fs.readdirSync(path.join(SITE, dir), { recursive: true })
  .map((f) => `${dir}/${String(f).replaceAll('\\', '/')}`)
  .filter((f) => f.endsWith(ext));
