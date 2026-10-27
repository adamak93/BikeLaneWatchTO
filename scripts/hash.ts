// Short content hashes, so browsers re-download files only when they change.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.join(import.meta.dirname, '..');

/** A 10-character hash of one or more files (paths relative to the repo root). */
export function hashFile(...files: string[]): string {
  const h = crypto.createHash('sha256');
  for (const f of files) h.update(fs.readFileSync(path.join(ROOT, f)));
  return h.digest('hex').slice(0, 10);
}

/** The basemap's version, for map/core.json?v=… and map/streets.json?v=…. */
export const basemapVersion = () => hashFile('public/map/core.json', 'public/map/streets.json');
