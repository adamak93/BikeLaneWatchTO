/* Reads crew reports from Bluesky's public, logged-out API: posts with the hashtag, checked against what
 * the trusted sources did in their own feeds. The Cloudflare Worker (worker/index.js) runs this too, on a
 * timer, so it and everything it imports must need only fetch: no DOM, no import.meta.env.
 *
 * How trusted sources verify (see the README):
 *   repost a tagged post                     → verified
 *   quote it with a note                     → verified, note shown
 *   quote it with #cleared                   → cleared (crew gone)
 *   quote it with #notverified               → hidden from the unverified list
 *   post their own report with the hashtag   → verified (quoting a post makes that the evidence)
 */
import type { Report, TrustedSource } from '../../types/report'
import { hasTag, optedOut, quotedRecord, recOf, tagsOf } from './posts'
import { toReport } from './report'
import type { BskyAuthor, BskyPost, QuotedPost } from './types'

/** Bluesky's public API, tried in order. */
const BSKY = ['https://api.bsky.app/xrpc', 'https://public.api.bsky.app/xrpc']
const SEARCH_PAGES = 3
const PAGE_SIZE = 100

/** The settings the reader needs (all in CONFIG). */
export interface ReaderConfig {
  /** Without the #. */
  HASHTAG: string
  /** Bluesky handles whose word counts. */
  TRUSTED_SOURCES: string[]
  CLEARED_TAG: string
  REJECT_TAG: string
  /** How far back to search. */
  LOOKBACK_HOURS: number
}

interface FeedItem {
  post: BskyPost
  reason?: { $type: string }
}

/** What the trusted sources did about one post. */
interface Verdict {
  verifiedBy: Set<string>
  notes: { by: string; text: string }[]
  cleared: boolean
  rejected: boolean
}

export interface LoadResult {
  /** Includes livestream posts (kind 'live'); callers drop those for now. */
  reports: Report[]
  /** Hashtag search failed, so only the trusted sources' own posts are in. */
  searchFailed: boolean
}

export function createReader(c: ReaderConfig) {
  const TAG = c.HASHTAG.replace(/^#/, '')
  const TAG_LC = TAG.toLowerCase()
  const tagged = (p: BskyPost) => hasTag(p, TAG_LC)
  /** Hashtags removed from a trusted source's quote, leaving their note. */
  const META_TAGS = new RegExp(`#(${TAG}|${c.CLEARED_TAG}|${c.REJECT_TAG})\\b`, 'gi')

  async function xrpc<T>(method: string, params: Record<string, string> | [string, string][]): Promise<T> {
    const qs = new URLSearchParams(params).toString()
    let err: unknown
    for (const base of BSKY) {
      try {
        const r = await fetch(`${base}/${method}?${qs}`)
        if (r.ok) return (await r.json()) as T
        err = new Error(`${method}: HTTP ${r.status}`)
      } catch (e) {
        err = e
      }
    }
    throw err
  }

  /** The trusted sources' profiles (for their avatars and account ids). Falls back to just the handles. */
  async function resolveTrustedSources(): Promise<TrustedSource[]> {
    const handles = c.TRUSTED_SOURCES.map((h) => h.replace(/^@/, ''))
    if (!handles.length) return []
    try {
      const d = await xrpc<{ profiles: BskyAuthor[] }>('app.bsky.actor.getProfiles', handles.map((h): [string, string] => ['actors', h]))
      return d.profiles
    } catch {
      return handles.map((handle) => ({ handle }))
    }
  }

  const newerThan = (p: BskyPost, cutoff: number) => new Date(recOf(p).createdAt || p.indexedAt || 0).getTime() >= cutoff

  /** Posts with the hashtag from the last LOOKBACK_HOURS, newest first. The logged-out API rejects `since`,
   * so it pages through the latest and stops at the cutoff. */
  async function searchTagged(): Promise<BskyPost[]> {
    const cutoff = Date.now() - c.LOOKBACK_HOURS * 3600e3
    const out: BskyPost[] = []
    let cursor: string | undefined
    for (let page = 0; page < SEARCH_PAGES; page++) {
      const params: Record<string, string> = { q: `#${TAG}`, sort: 'latest', limit: String(PAGE_SIZE) }
      if (cursor) params.cursor = cursor
      const d = await xrpc<{ posts?: BskyPost[]; cursor?: string }>('app.bsky.feed.searchPosts', params)
      const posts = d.posts || []
      out.push(...posts.filter((x) => newerThan(x, cutoff)))
      cursor = d.cursor
      if (!cursor || posts.length < PAGE_SIZE || !posts.every((x) => newerThan(x, cutoff))) break
    }
    return out
  }

  /** Goes through each trusted source's recent posts and reposts and records what they did. */
  async function readTrustedFeeds(sources: TrustedSource[]) {
    const verdicts = new Map<string, Verdict>()
    /** Reports they reposted, by URI. */
    const reposted = new Map<string, BskyPost>()
    /** Their own reports, with the post they quote as evidence. */
    const ownReports: { post: BskyPost; by: string; evidence: QuotedPost | null }[] = []
    /** Their quote-posts about other reports: not reports themselves. */
    const commentary = new Set<string>()
    const verdict = (uri: string) => {
      let v = verdicts.get(uri)
      if (!v) verdicts.set(uri, (v = { verifiedBy: new Set(), notes: [], cleared: false, rejected: false }))
      return v
    }

    await Promise.all(sources.map(async (m) => {
      let feed: FeedItem[]
      try {
        feed = (await xrpc<{ feed: FeedItem[] }>('app.bsky.feed.getAuthorFeed', { actor: m.did || m.handle, limit: '100', filter: 'posts_no_replies' })).feed
      } catch (e) {
        console.warn('Trusted-source feed failed', m.handle, e)
        return
      }
      for (const item of feed) {
        const p = item.post
        if (item.reason?.$type === 'app.bsky.feed.defs#reasonRepost') {
          if (tagged(p)) { verdict(p.uri).verifiedBy.add(m.handle); reposted.set(p.uri, p) }
          continue
        }
        if (!tagged(p)) continue
        const q = quotedRecord(p.embed)
        if (q && tagged(q)) { // a quote-post about another report
          commentary.add(p.uri)
          const v = verdict(q.uri)
          const tags = tagsOf(p)
          if (tags.has(c.REJECT_TAG.toLowerCase())) { v.rejected = true; continue }
          if (tags.has(c.CLEARED_TAG.toLowerCase())) v.cleared = true
          v.verifiedBy.add(m.handle)
          const note = (recOf(p).text || '').replace(META_TAGS, '').trim()
          if (note) v.notes.push({ by: m.handle, text: note })
        } else {
          ownReports.push({ post: p, by: m.handle, evidence: q })
        }
      }
    }))
    return { verdicts, reposted, ownReports, commentary }
  }

  /** Full posts for these URIs, 25 at a time (the API's limit). */
  async function fetchPosts(uris: string[]): Promise<BskyPost[]> {
    const out: BskyPost[] = []
    for (let i = 0; i < uris.length; i += 25) {
      try {
        out.push(...(await xrpc<{ posts: BskyPost[] }>('app.bsky.feed.getPosts', uris.slice(i, i + 25).map((u): [string, string] => ['uris', u]))).posts)
      } catch (e) {
        console.warn('getPosts failed', e)
      }
    }
    return out
  }

  /** All current reports, verified or not. `sources` from resolveTrustedSources(). */
  async function loadReports(sources: TrustedSource[]): Promise<LoadResult> {
    let searchFailed = false
    const [found, feeds] = await Promise.all([
      searchTagged().catch((e) => { searchFailed = true; console.warn(e); return [] as BskyPost[] }),
      readTrustedFeeds(sources),
    ])
    const { verdicts, reposted, ownReports, commentary } = feeds

    // Every post that might be a report, by URI.
    const byUri = new Map<string, BskyPost>()
    for (const p of found) {
      if (commentary.has(p.uri) || optedOut(p.author)) continue
      const q = quotedRecord(p.embed)
      if (q && tagged(q)) continue // someone's commentary on another report
      byUri.set(p.uri, p)
    }
    reposted.forEach((p, uri) => byUri.set(uri, p))
    // Reports the trusted sources quoted that the search didn't return (older, or search failed).
    for (const p of await fetchPosts([...verdicts.keys()].filter((u) => !byUri.has(u)))) byUri.set(p.uri, p)

    const reports = ownReports.map((s) => toReport(s.post, { verifiedBy: [s.by], evidence: s.evidence }))
    const ownUris = new Set(ownReports.map((s) => s.post.uri))
    const sourceDids = new Set(sources.map((m) => m.did).filter(Boolean))
    for (const [uri, p] of byUri) {
      if (ownUris.has(uri)) continue
      if (sourceDids.has(p.author.did) && !verdicts.has(uri)) continue // a trusted source's own post, already handled
      const v = verdicts.get(uri)
      if (v?.rejected && !v.verifiedBy.size) continue
      reports.push(toReport(p, v ? { verifiedBy: [...v.verifiedBy], notes: v.notes, cleared: v.cleared } : {}))
    }
    return { reports, searchFailed }
  }

  return { resolveTrustedSources, loadReports }
}
