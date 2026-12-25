/* The site account's atmo.rsvp events (src/lib/bluesky/events.ts) and how they show (src/utils/accountEvent.ts). */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadAccountEvents, richText, streetFirst, toAccountEvent } from '../src/lib/bluesky/events'
import { SAFE_LINK } from '../src/lib/markdown'
import { toUpcoming } from '../src/utils/accountEvent'

const DID = 'did:plc:iijfgadi4xq546naj7mqwtqr'
const URI = `at://${DID}/community.lexicon.calendar.event/3n4qrcrbarcab`
const BEFORE = Date.parse('2026-12-16T00:00:00Z')

// Shaped like the real record atmo.rsvp saved (trimmed).
// Not typed as CalendarRecord, so the fields this code ignores (region, country, theme…) can stay.
const RECORD = {
  $type: 'community.lexicon.calendar.event',
  name: 'Rec Hub DIY by Cycle TO',
  mode: 'community.lexicon.calendar.event#inperson',
  status: 'community.lexicon.calendar.event#scheduled',
  startsAt: '2026-12-17T17:00:00.000Z',
  endsAt: '2026-12-17T18:00:00.000Z',
  timezone: 'America/Toronto',
  locations: [{ $type: 'community.lexicon.location.address', region: 'Ontario', street: 'Richmond Street West 401', country: 'CA', locality: 'Toronto' }],
  createdWith: 'https://atmo.rsvp',
  description: 'Hosted by @cycletoronto.bsky.social\n\n#BikeTO\n\nhttps://www.cycleto.ca/rec_hub_diy_20261217',
  facets: [
    { index: { byteStart: 10, byteEnd: 35 }, features: [{ $type: 'app.bsky.richtext.facet#mention', did: 'did:plc:biwbfmc6xk4e6kxxmaf24uqt' }] },
    { index: { byteStart: 37, byteEnd: 44 }, features: [{ $type: 'app.bsky.richtext.facet#tag', tag: 'BikeTO' }] },
    { index: { byteStart: 46, byteEnd: 89 }, features: [{ $type: 'app.bsky.richtext.facet#link', uri: 'https://www.cycleto.ca/rec_hub_diy_20261217' }] },
  ],
}

describe('atmo.rsvp events', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('reads a record', () => {
    const ev = toAccountEvent(DID, URI, RECORD, BEFORE)!
    expect(ev).toMatchObject({
      rkey: '3n4qrcrbarcab',
      name: 'Rec Hub DIY by Cycle TO',
      starts: '2026-12-17T17:00:00.000Z',
      ends: '2026-12-17T18:00:00.000Z',
      place: '401 Richmond Street West, Toronto',
      address: '401 Richmond Street West, Toronto',
      coords: null,
      url: `https://atmo.rsvp/p/${DID}/e/3n4qrcrbarcab`,
    })
    expect(ev.description).toEqual([
      [{ text: 'Hosted by ' }, { text: '@cycletoronto.bsky.social', href: 'https://bsky.app/profile/did%3Aplc%3Abiwbfmc6xk4e6kxxmaf24uqt' }],
      [{ text: '#BikeTO' }],
      [{ text: 'https://www.cycleto.ca/rec_hub_diy_20261217', href: 'https://www.cycleto.ca/rec_hub_diy_20261217' }],
    ])
  })

  it('skips events that ended, were cancelled or postponed, or are incomplete', () => {
    expect(toAccountEvent(DID, URI, RECORD, Date.parse('2026-12-17T18:00:00Z'))).toBeNull()
    expect(toAccountEvent(DID, URI, { ...RECORD, status: 'community.lexicon.calendar.event#cancelled' }, BEFORE)).toBeNull()
    expect(toAccountEvent(DID, URI, { ...RECORD, status: 'community.lexicon.calendar.event#postponed' }, BEFORE)).toBeNull()
    expect(toAccountEvent(DID, URI, { ...RECORD, name: ' ' }, BEFORE)).toBeNull()
    expect(toAccountEvent(DID, URI, { ...RECORD, startsAt: 'soon' }, BEFORE)).toBeNull()
  })

  it('fills in a missing end, a map spot, and places that are online or not set', () => {
    expect(toAccountEvent(DID, URI, { ...RECORD, endsAt: undefined }, BEFORE)!.ends).toBe('2026-12-17T19:00:00.000Z')
    const geo = toAccountEvent(DID, URI, { ...RECORD, locations: [{ $type: 'community.lexicon.location.geo', latitude: '43.6486', longitude: '-79.3951', name: 'Rec Hub' }] }, BEFORE)!
    expect(geo).toMatchObject({ coords: [43.6486, -79.3951], place: 'Rec Hub', address: null })
    expect(toAccountEvent(DID, URI, { ...RECORD, locations: [], mode: 'community.lexicon.calendar.event#virtual' }, BEFORE)!.place).toBe('Online')
    expect(toAccountEvent(DID, URI, { ...RECORD, locations: undefined }, BEFORE)!.place).toBe('Place to be announced')
    // Not made with atmo.rsvp: no RSVP link, since its page might not be there.
    expect(toAccountEvent(DID, URI, { ...RECORD, createdWith: 'https://example.com' }, BEFORE)!.url).toBeNull()
  })

  it('puts the house number first', () => {
    expect(streetFirst('Richmond Street West 401')).toBe('401 Richmond Street West')
    expect(streetFirst('401 Richmond St W')).toBe('401 Richmond St W')
    expect(streetFirst('Bloor St W')).toBe('Bloor St W')
  })

  it('makes only https links, and keeps text with emoji whole', () => {
    const text = '🚲 Ride! Details here'
    const at = new TextEncoder().encode('🚲 Ride! ').length
    const end = at + 'Details'.length
    const link = (uri: string) => [{ index: { byteStart: at, byteEnd: end }, features: [{ $type: 'app.bsky.richtext.facet#link', uri }] }]
    expect(richText(text, link('https://example.com/a'))).toEqual([[{ text: '🚲 Ride! ' }, { text: 'Details', href: 'https://example.com/a' }, { text: ' here' }]])
    expect(richText(text, link('javascript:alert(1)'))).toEqual([[{ text: text }]])
    expect(richText(text, link('http://example.com'))).toEqual([[{ text: text }]])
    expect(richText('one\ntwo\n\n\nthree ')).toEqual([[{ text: 'one two' }], [{ text: 'three' }]])
    // Addresses typed without a link facet (as atmo.rsvp saved one after an edit).
    expect(richText('#BikeTO\n\nwww.cycleto.ca/rec_hub_diy_20261217')).toEqual([[{ text: '#BikeTO' }], [{ text: 'www.cycleto.ca/rec_hub_diy_20261217', href: 'https://www.cycleto.ca/rec_hub_diy_20261217' }]])
    expect(richText('See https://example.com/x. Or http://example.com')).toEqual([[{ text: 'See ' }, { text: 'https://example.com/x', href: 'https://example.com/x' }, { text: '. Or http://example.com' }]])
  })

  it('shows like an event file', () => {
    const ev = toUpcoming(toAccountEvent(DID, URI, RECORD, BEFORE)!)
    expect(ev).toMatchObject({ id: 'event-rsvp-3n4qrcrbarcab', section: 'rsvp-3n4qrcrbarcab', kind: 'Event', link: `https://atmo.rsvp/p/${DID}/e/3n4qrcrbarcab` })
    expect(ev.starts.toISOString()).toBe('2026-12-17T17:00:00.000Z')
    expect(ev.banner).toBe('Rec Hub DIY by Cycle TO · Thu, Dec 17 · 12:00 PM')
    expect(ev.content.meta.linkLabel).toBe('RSVP')
    // Every link passes the same rule as links in content files.
    const hrefs = ev.content.blocks.flatMap((b) => (b.t === 'p' ? b.c : [])).flatMap((n) => (n.t === 'link' ? [n.href] : []))
    expect(hrefs).toHaveLength(2)
    for (const h of hrefs) expect(h).toMatch(SAFE_LINK)
  })

  it('lists them from the repo, soonest first', async () => {
    const later = { ...RECORD, name: 'Later', startsAt: '2026-12-20T17:00:00.000Z', endsAt: '2026-12-20T18:00:00.000Z' }
    const fetchMock = vi.fn<(url: string) => Promise<Response>>(async () => new Response(JSON.stringify({
      records: [{ uri: `${URI}x`, value: later }, { uri: URI, value: RECORD }, { uri: `${URI}y`, value: { name: 'broken' } }],
    })))
    vi.stubGlobal('fetch', fetchMock)
    const list = await loadAccountEvents(DID, 'https://pds.example/xrpc', BEFORE)
    expect(list.map((e) => e.name)).toEqual(['Rec Hub DIY by Cycle TO', 'Later'])
    expect(fetchMock.mock.calls[0][0]).toBe(`https://pds.example/xrpc/com.atproto.repo.listRecords?repo=${encodeURIComponent(DID)}&collection=community.lexicon.calendar.event&limit=100`)

    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 502 })))
    await expect(loadAccountEvents(DID, 'https://pds.example/xrpc', BEFORE)).rejects.toThrow('HTTP 502')
  })
})
