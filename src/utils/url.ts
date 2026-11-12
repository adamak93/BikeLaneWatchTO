/** The URL if it's http(s), otherwise null. Use on every link that comes from outside (posts, permits). */
export function safeUrl(u: string | undefined | null): string | null {
  if (!u) return null
  try {
    const x = new URL(u)
    return /^https?:$/.test(x.protocol) ? x.href : null
  } catch {
    return null
  }
}

/** A shareable link to a page of this site, like linkTo('/map/<id>'). Never carries ?demo. */
export const linkTo = (path: string): string => new URL(path, location.origin).href
