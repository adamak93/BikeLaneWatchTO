/* Old #hash links, from before the site had real paths. Ported from site/js/lib/paths.js.
 *   /            Get involved (the landing page)     /#<section>
 *   /map         the map                             /map/<id>   a report or stretch of work
 *   /info        Rights & info                       /info#<section>
 *   /cam/<id>    a traffic camera, over the map
 */

/** Is this one of the site's pages (as opposed to a file like /cameras.json)? */
export const isPagePath = (p: string): boolean => /^\/(?:(?:map|info)\/?|map\/[^/]+|cam\/[^/]+)?$/.test(p)

/** Adds the current ?search (that's ?demo) to a path that has none of its own: '/map#x' + '?demo' → '/map?demo#x'. */
export function withSearch(to: string, search: string): string {
  if (!search) return to
  const i = to.indexOf('#')
  const [path, hash] = i < 0 ? [to, ''] : [to.slice(0, i), to.slice(i)]
  return path.includes('?') ? to : `${path}${search}${hash}`
}

/**
 * '#info/removals' → '/info#removals', '#map/<id>' → '/map/<id>', '#involved' → '/'. Used for links shared
 * before the site had real paths, and for links in content files (which keep the #tab/section form).
 * Null for anything else, like a plain '#section'.
 */
export function pathFromHash(hash: string): string | null {
  const [tab, ...rest] = hash.replace(/^#/, '').split('/')
  const id = rest.join('/')
  switch (tab) {
    case 'involved': return id ? `/#${id}` : '/'
    case 'info': return id ? `/info#${id}` : '/info'
    case 'map': return id ? `/map/${id}` : '/map'
    case 'cam': return id ? `/cam/${id}` : '/map'
    default: return null
  }
}
