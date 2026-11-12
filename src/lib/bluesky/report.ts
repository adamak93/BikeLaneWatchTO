/* A Bluesky post → the crew Report the site shows. Ported from toItem() in site/js/shared/core.js. */
import type { Report } from '../../types/report'
import { safeUrl } from '../../utils/url'
import { parseFields, type ReportFields } from './fields'
import { collectMedia, facetLinks, postUrl, recOf } from './posts'
import { isLivestream } from './streams'
import type { BskyPost, QuotedPost } from './types'

/** What the trusted sources did about a post (worked out by the reader from their feeds). */
export interface Verification {
  /** Trusted sources who reposted it, quoted it, or posted it themselves. */
  verifiedBy?: string[]
  /** Their notes, from quote-posts. */
  notes?: { by: string; text: string }[]
  /** A trusted source quoted it with #cleared: the crew has left. */
  cleared?: boolean
  /** A trusted source's own report that quotes someone else's post (news, a video) as evidence. Its
   * location fills in what the report leaves out, and its photos and link are added. */
  evidence?: QuotedPost | null
}

/** Fields from the report's own text win; the evidence fills in only what it left blank. */
function withEvidence(own: ReportFields, evidence: QuotedPost): ReportFields {
  const filled = Object.fromEntries(Object.entries(own).filter(([, v]) => v))
  return { ...parseFields(recOf(evidence).text || ''), ...filled }
}

export function toReport(post: BskyPost, { verifiedBy = [], notes = [], cleared = false, evidence = null }: Verification = {}): Report {
  const rec = recOf(post)
  const text = rec.text || ''
  const url = postUrl(post)

  let f = parseFields(text)
  if (!f.where && evidence) f = withEvidence(f, evidence)

  // Photos, video and links: the post's own, the full-length links in its text, then the evidence's.
  const media = collectMedia(post.embed, { images: [], videos: [], links: [] }, url)
  media.links.push(...facetLinks(rec))
  if (evidence) {
    for (const e of evidence.embeds || []) collectMedia(e, media, postUrl(evidence))
    media.links.push({ uri: postUrl(evidence), title: `Evidence: @${evidence.author.handle}` })
  }
  // Only safe http(s) links, each once, and not the post itself.
  const seen = new Set<string>()
  media.links = media.links.flatMap((l) => {
    const u = safeUrl(l.uri)
    if (!u || seen.has(u) || u === url) return []
    seen.add(u)
    return [{ ...l, uri: u }]
  })

  const created = new Date(rec.createdAt || post.indexedAt || '')
  return {
    id: post.uri,
    kind: isLivestream(text, media) ? 'live' : 'sighting',
    url,
    text,
    author: post.author,
    created,
    when: f.when || created,
    where: f.where,
    heading: f.heading,
    what: f.what,
    coords: f.coords || null,
    approx: false,
    media,
    verified: verifiedBy.length > 0,
    verifiedBy,
    notes,
    cleared,
  }
}
