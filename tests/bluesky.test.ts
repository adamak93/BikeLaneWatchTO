/* Bluesky posts → crew reports, Toronto time, and the reader's rules for trusted sources. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CONFIG } from '../src/constants/config'
import { parseFields } from '../src/lib/bluesky/fields'
import { hasTag } from '../src/lib/bluesky/posts'
import { createReader } from '../src/lib/bluesky/reader'
import { toReport } from '../src/lib/bluesky/report'
import { isStreamLink } from '../src/lib/bluesky/streams'
import type { BskyPost } from '../src/lib/bluesky/types'
import { esc } from '../src/utils/html'
import { torontoToDate } from '../src/utils/time'
import { safeUrl } from '../src/utils/url'

// ── Fixtures shaped like real Bluesky API responses ──
const TAG = CONFIG.HASHTAG
const enc = new TextEncoder()
const facet = (text: string, sub: string, feature: { $type: string; tag?: string; uri?: string }) => {
  const i = enc.encode(text.slice(0, text.indexOf(sub))).length
  return { index: { byteStart: i, byteEnd: i + enc.encode(sub).length }, features: [feature] }
}
function post(text: string, { links = [] as [string, string][], embed = undefined as unknown, uri = 'at://did:plc:test123/app.bsky.feed.post/3abc' } = {}): BskyPost {
  // Every #hashtag gets a facet, as Bluesky's composer adds them.
  const facets = [...text.matchAll(/#(\w+)/g)].map(([sub, tag]) => facet(text, sub, { $type: 'app.bsky.richtext.facet#tag', tag }))
  for (const [shown, full] of links) facets.push(facet(text, shown, { $type: 'app.bsky.richtext.facet#link', uri: full }))
  return {
    uri, cid: 'x',
    author: { did: 'did:plc:test123', handle: 'reporter.bsky.social', labels: [] },
    record: { $type: 'app.bsky.feed.post', text, createdAt: '2026-10-14T11:35:00.000Z', facets },
    embed, indexedAt: '2026-10-14T11:35:01.000Z',
  } as BskyPost
}
// Bluesky's composer shortens long links in the visible text; the full URL lives in the facet.
const reportText = `🚧 Crew removing lane #${TAG}\nWhere: Bloor St W & Islington Ave\nHeading: East\nWhen: 2026-10-14 07:30\nGPS: 43.64468,-79.52345\nyoutube.com/watch?v=dQw4w9...`
const reportPost = post(reportText, {
  links: [['youtube.com/watch?v=dQw4w9...', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ']],
  embed: { $type: 'app.bsky.embed.images#view', images: [{ thumb: 'https://cdn.bsky.app/img/feed_thumbnail/plain/x/y', fullsize: 'https://cdn.bsky.app/img/feed_fullsize/plain/x/y', alt: 'Trucks on Bloor' }] },
})
const livePost = post(`🔴 LIVE at a bike lane removal #${TAG}\nLive: youtube.com/live/dQw4w9WgXcQ\nWhere: Bloor St W & Royal York Rd`, {
  links: [['youtube.com/live/dQw4w9WgXcQ', 'https://www.youtube.com/live/dQw4w9WgXcQ?si=abc']],
})

describe('posts → reports', () => {
  it('reads where, heading, Toronto time, GPS, photos and full links', () => {
    const r = toReport(reportPost)
    expect(r.kind).toBe('sighting')
    expect(r.where).toBe('Bloor St W & Islington Ave')
    expect(r.heading).toBe('East')
    expect(r.what).toBe('Crew removing lane')
    expect(r.when.toISOString(), '07:30 EDT').toBe('2026-10-14T11:30:00.000Z')
    expect(r.coords).toEqual([43.64468, -79.52345])
    expect(r.media.images).toHaveLength(1)
    expect(r.media.links.map((l) => l.uri), 'the full link (from the facet), not the shortened text').toContain('https://www.youtube.com/watch?v=dQw4w9WgXcQ')
    expect(r.verified).toBe(false)
  })

  it('spots livestream posts (kept out of the crew reports)', () => {
    expect(toReport(livePost).kind).toBe('live')
    expect(toReport(post(`🔴 Crew on Bloor #${TAG}`)).kind, 'live text but nothing to watch').toBe('sighting')
  })

  it('recognises stream links across platforms', () => {
    for (const u of ['https://youtu.be/dQw4w9WgXcQ', 'https://m.youtube.com/watch?v=dQw4w9WgXcQ', 'https://www.twitch.tv/somestreamer',
      'https://kick.com/abc_def', 'https://www.instagram.com/someone/live/', 'https://www.tiktok.com/@x/live']) {
      expect(isStreamLink(u), u).toBe(true)
    }
    expect(isStreamLink('https://example.com/x')).toBe(false)
    expect(isStreamLink('https://www.twitch.tv/directory')).toBe(false)
    expect(isStreamLink('javascript:alert(1)')).toBe(false)
  })

  it('neutralises dangerous links and markup', () => {
    expect(safeUrl('javascript:alert(1)')).toBeNull()
    expect(safeUrl('data:text/html,hi')).toBeNull()
    expect(safeUrl('https://example.com/a')).toBe('https://example.com/a')
    expect(esc('<img src=x onerror="1">')).not.toMatch(/[<>"]/)
    const sneaky = post(`🚧 Crew #${TAG}\nWhere: Bloor & Spadina\nclick me`, { links: [['click me', 'javascript:alert(1)']] })
    expect(toReport(sneaky).media.links.map((l) => l.uri)).not.toContain('javascript:alert(1)')
  })

  it('matches the hashtag exactly', () => {
    expect(hasTag(reportPost, TAG.toLowerCase())).toBe(true)
    const longer = { record: { text: `#${TAG}ers unrelated`, facets: [] } } as unknown as BskyPost
    expect(hasTag(longer, TAG.toLowerCase()), 'matched a longer hashtag').toBe(false)
  })

  it('ignores GPS outside Toronto', () => {
    expect(parseFields('Where: somewhere\nGPS: 45.50170,-73.56730').coords, 'Montreal').toBeUndefined()
  })
})

describe('Toronto time', () => {
  it('handles daylight saving', () => {
    expect(torontoToDate('2026-07-01', '12:00').toISOString(), 'summer').toBe('2026-07-01T16:00:00.000Z')
    expect(torontoToDate('2026-12-01', '12:00').toISOString(), 'winter').toBe('2026-12-01T17:00:00.000Z')
    // The night the clocks go back (1 Nov 2026), and forward (8 Mar 2026).
    expect(torontoToDate('2026-11-01', '12:00').toISOString()).toBe('2026-11-01T17:00:00.000Z')
    expect(torontoToDate('2026-03-08', '12:00').toISOString()).toBe('2026-03-08T16:00:00.000Z')
  })
})

describe('Bluesky reader', () => {
  afterEach(() => { vi.unstubAllGlobals() })

  /** Answers the reader's API calls from `bodies`, by method name. */
  function fakeApi(bodies: Record<string, unknown>) {
    const calls: string[] = []
    vi.stubGlobal('fetch', async (url: string) => {
      const m = new URL(url).pathname.split('/').pop()!
      calls.push(m)
      const body = bodies[m]
      return { ok: !!body, status: body ? 200 : 404, json: async () => body }
    })
    return calls
  }
  const fresh = (p: BskyPost, uri = p.uri) => ({ ...p, uri, record: { ...p.record, createdAt: new Date().toISOString() } }) as BskyPost
  const source = { did: 'did:plc:source1', handle: 'source.bsky.social' }
  const reader = () => createReader({ ...CONFIG, TRUSTED_SOURCES: [source.handle] })

  it('a report reposted by a trusted source comes back verified, and survives JSON', async () => {
    const p = fresh(reportPost)
    fakeApi({
      'app.bsky.actor.getProfiles': { profiles: [source] },
      'app.bsky.feed.searchPosts': { posts: [p] },
      'app.bsky.feed.getAuthorFeed': { feed: [{ post: p, reason: { $type: 'app.bsky.feed.defs#reasonRepost' } }] },
      'app.bsky.feed.getPosts': { posts: [] },
    })
    const B = reader()
    const { reports, searchFailed } = await B.loadReports(await B.resolveTrustedSources())
    expect(searchFailed).toBe(false)
    expect(reports).toHaveLength(1)
    expect(reports[0].verified).toBe(true)
    expect(reports[0].verifiedBy).toEqual([source.handle])
    expect(JSON.parse(JSON.stringify(reports[0])).when, 'the Worker sends reports as JSON').toBe(reports[0].when.toISOString())
  })

  it('#cleared and #notverified quote-posts change a report; the quotes themselves are not reports', async () => {
    const a = fresh(reportPost, 'at://did:plc:test123/app.bsky.feed.post/a')
    const b = fresh(reportPost, 'at://did:plc:test123/app.bsky.feed.post/b')
    const quote = (target: BskyPost, text: string, uri: string) => ({
      ...post(`${text} #${TAG}`, { uri, embed: { $type: 'app.bsky.embed.record#view', record: { ...target, $type: 'app.bsky.embed.record#viewRecord', value: target.record } } }),
      author: { ...source, labels: [] },
    }) as BskyPost
    const cleared = quote(a, `Crew gone #${CONFIG.CLEARED_TAG}`, 'at://did:plc:source1/app.bsky.feed.post/q1')
    const rejected = quote(b, `#${CONFIG.REJECT_TAG}`, 'at://did:plc:source1/app.bsky.feed.post/q2')
    fakeApi({
      'app.bsky.actor.getProfiles': { profiles: [source] },
      'app.bsky.feed.searchPosts': { posts: [a, b, cleared, rejected] },
      'app.bsky.feed.getAuthorFeed': { feed: [{ post: cleared }, { post: rejected }] },
      'app.bsky.feed.getPosts': { posts: [] },
    })
    const B = reader()
    const { reports } = await B.loadReports(await B.resolveTrustedSources())
    expect(reports.map((r) => r.id)).toEqual([a.uri])
    expect(reports[0].cleared).toBe(true)
    expect(reports[0].verified).toBe(true)
    expect(reports[0].notes).toEqual([{ by: source.handle, text: 'Crew gone' }])
  })

  it('falls back to the plain handles when profiles can\'t be looked up, and reports a failed search', async () => {
    fakeApi({ 'app.bsky.feed.getAuthorFeed': { feed: [] } })
    const B = reader()
    const sources = await B.resolveTrustedSources()
    expect(sources).toEqual([{ handle: source.handle }])
    const { reports, searchFailed } = await B.loadReports(sources)
    expect(searchFailed).toBe(true)
    expect(reports).toEqual([])
  })
})
