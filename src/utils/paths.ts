/* The site's page paths, and the old #hash links that map onto them. Pure (no DOM), so the content
 * renderer and the tests use it too.
 *   /            Get involved (the landing page)     /#<section>
 *   /map         the map                             /map/<id>   a report, stretch of work or event
 *   /info        Rights & info                       /info#<section>
 * Old links: /cam/<id> (traffic cameras, removed in v3) and #map/<id>-style links still land somewhere.
 */

export type Tab = 'involved' | 'map' | 'info';

export const TAB_PATHS: Record<Tab, string> = { involved: '/', map: '/map', info: '/info' };

/** Is this one of the site's pages (as opposed to a file like /media/photo.jpg)? */
export const isPagePath = (p: string) => /^\/(?:(?:map|info)\/?|map\/[^/]+|cam\/[^/]+)?$/.test(p);

/**
 * '#info/removals' → '/info#removals', '#map/<id>' → '/map/<id>', '#involved' → '/'. Used for links shared
 * before the site had real paths, and for links in content files (which use the #tab/section form).
 * Null for anything else, like a plain '#section'.
 */
export function pathFromHash(hash: string): string | null {
  const [tab, ...rest] = hash.replace(/^#/, '').split('/');
  const id = rest.join('/');
  switch (tab) {
    case 'involved':
      return id ? `/#${id}` : '/';
    case 'info':
      return id ? `/info#${id}` : '/info';
    case 'map':
      return id ? `/map/${id}` : '/map';
    case 'cam':
      return '/map';
    default:
      return null;
  }
}

/** What a URL shows: a page, or (for old and unknown links) the URL to replace it with. */
export type Route =
  | { kind: 'redirect'; to: string }
  | { kind: 'page'; tab: Tab; id: string | null; section: string | null };

export function parseRoute(pathname: string, hash: string): Route {
  const legacy = hash && pathFromHash(hash);
  if (legacy) return { kind: 'redirect', to: legacy };
  if (!isPagePath(pathname)) return { kind: 'redirect', to: `/${hash}` };
  const [first, second] = pathname.split('/').filter(Boolean).map(safeDecode);
  if (first === 'cam') return { kind: 'redirect', to: '/map' }; // traffic cameras were removed in v3
  const tab: Tab = first === 'map' || first === 'info' ? first : 'involved';
  const section = safeDecode(hash.slice(1)) || null;
  return {
    kind: 'page',
    tab,
    id: tab === 'map' ? (second ?? null) : null,
    section: tab === 'map' ? null : section,
  };
}

function safeDecode(s: string) {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}
