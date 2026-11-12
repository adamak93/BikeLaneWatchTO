/* Reading Bluesky posts: their text, hashtags, quoted posts, photos, video and links. Pure functions, no
 * network and no app imports, so the Worker can use them too. Ported from site/js/shared/core.js.
 */
import type { ReportMedia } from '../../types/report'
import type { BskyAuthor, BskyPost, Embed, PostRecord, QuotedPost } from './types'

/** What the author wrote. Full posts keep it in `record`, quoted posts in `value`. */
export const recOf = (p: BskyPost): PostRecord => p.record || p.value || {}

/** The author asked not to be shown to logged-out viewers, which is what this site is. */
export const optedOut = (a: BskyAuthor | undefined): boolean => (a?.labels || []).some((l) => l.val === '!no-unauthenticated')

/** The post's hashtags, lowercase, without the #: from the text's annotations and the extra `tags`. */
export function tagsOf(p: BskyPost): Set<string> {
  const rec = recOf(p)
  const inText = (rec.facets || [])
    .flatMap((f) => f.features || [])
    .filter((f) => f.$type === 'app.bsky.richtext.facet#tag' && f.tag)
    .map((f) => f.tag!.toLowerCase())
  return new Set([...inText, ...(rec.tags || []).map((t) => t.toLowerCase())])
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * Has this exact hashtag (lowercase, no #). Also checks the text itself, for posts made without
 * annotations. #TOBikeLaneWatchers doesn't count as #TOBikeLaneWatch.
 */
export const hasTag = (p: BskyPost, tag: string): boolean =>
  tagsOf(p).has(tag) || new RegExp(`#${escapeRegExp(tag)}(?![\\w])`, 'i').test(recOf(p).text || '')

/** The post this one quotes, or null (no quote, or the quoted post was deleted or blocked). */
export function quotedRecord(embed: Embed | undefined): QuotedPost | null {
  if (!embed) return null
  const r = embed.$type === 'app.bsky.embed.record#view' ? embed.record
    : embed.$type === 'app.bsky.embed.recordWithMedia#view' ? embed.record?.record
    : undefined
  return r && r.$type === 'app.bsky.embed.record#viewRecord' ? r : null
}

/** The post's page on bsky.app. */
export const postUrl = (p: BskyPost): string =>
  `https://bsky.app/profile/${p.author.handle || p.author.did}/post/${p.uri.split('/').pop()}`

/**
 * Adds an embed's photos, video and link card to `out`, and returns it. `url` is the post's own page: a
 * Bluesky video links there, since it plays inside Bluesky.
 */
export function collectMedia(embed: Embed | undefined, out: ReportMedia, url: string): ReportMedia {
  if (!embed) return out
  const t = embed.$type || ''
  if (t.startsWith('app.bsky.embed.images')) {
    for (const i of embed.images || []) out.images.push({ thumb: i.thumb, full: i.fullsize, alt: i.alt })
  } else if (t.startsWith('app.bsky.embed.video')) {
    out.videos.push({ thumb: embed.thumbnail, url, alt: embed.alt })
  } else if (t.startsWith('app.bsky.embed.external')) {
    if (embed.external?.uri) out.links.push({ uri: embed.external.uri, title: embed.external.title })
  } else if (t.startsWith('app.bsky.embed.recordWithMedia')) {
    collectMedia(embed.media, out, url) // a quote with photos: the photos are in `media`
  }
  return out
}

/** Links in the text, at full length. (The text itself shows links shortened, like "youtube.com/watch?v=dQw4…".) */
export const facetLinks = (rec: PostRecord): { uri: string }[] =>
  (rec.facets || [])
    .flatMap((f) => f.features || [])
    .filter((f) => f.$type === 'app.bsky.richtext.facet#link' && f.uri)
    .map((f) => ({ uri: f.uri! }))
