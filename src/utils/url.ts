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
