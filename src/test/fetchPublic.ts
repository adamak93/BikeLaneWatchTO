/* A fetch for tests: site paths ('/basemap/core.json?v=…') are answered from public/ on disk, like
 * the real server would. Everything else (Bluesky, Nominatim, /api/status) gets a 404, so tests never
 * touch the network unless they stub fetch themselves.
 */
import fs from 'node:fs';
import path from 'node:path';

const PUBLIC = path.resolve(import.meta.dirname, '../../public');

export async function fetchPublic(input: string | URL | Request): Promise<Response> {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if (url.startsWith('/') && !url.startsWith('/api/')) {
    const file = path.join(PUBLIC, url.split('?')[0]!);
    if (fs.existsSync(file)) return new Response(fs.readFileSync(file), { status: 200 });
  }
  return new Response('Not found', { status: 404 });
}
