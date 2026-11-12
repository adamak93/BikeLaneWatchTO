/* The site's page paths, and the old #hash links that map onto them. Pure (no DOM), so the content
 * renderer and tools/check.mjs use it too.
 *   /            Get involved (the landing page)     /#<section>
 *   /map         the map                             /map/<id>   a report or stretch of work
 *   /info        Rights & info                       /info#<section>
 *   /cam/<id>    a traffic camera, over the map
 */

export const TAB_PATHS = { involved: '/', map: '/map', info: '/info' };

/** Is this one of the site's pages (as opposed to a file like /css/base.css)? */
export const isPagePath = (p) => /^\/(?:(?:map|info)\/?|map\/[^/]+|cam\/[^/]+)?$/.test(p);

/**
 * '#info/removals' → '/info#removals', '#map/<id>' → '/map/<id>', '#involved' → '/'. Used for links shared
 * before the site had real paths, and for links in content files (which keep v2's #tab/section form).
 * Null for anything else, like a plain '#section'.
 */
export function pathFromHash(hash) {
  const [tab, ...rest] = hash.replace(/^#/, '').split('/');
  const id = rest.join('/');
  switch (tab) {
    case 'involved': return id ? `/#${id}` : '/';
    case 'info': return id ? `/info#${id}` : '/info';
    case 'map': return id ? `/map/${id}` : '/map';
    case 'cam': return id ? `/cam/${id}` : '/map';
    default: return null;
  }
}
