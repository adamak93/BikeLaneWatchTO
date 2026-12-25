/* Events the site's own Bluesky account made on atmo.rsvp (CONFIG.EVENTS_ACCOUNT). atmo.rsvp saves each one in
 * the account's repo as a community.lexicon.calendar.event record, so making an event there puts it on the
 * site within minutes, with no file and no push. They show like the ones in src/content/events/.
 *
 * The Worker reads them on a timer (worker/index.js). The browser reads them itself only when the Worker's
 * copy is missing or stale. Shared with the Worker, so this needs only fetch: no DOM, no import.meta.env.
 */
import { safeUrl } from '../../utils/url'

export const CALENDAR_EVENT = 'community.lexicon.calendar.event'

/** Text with its links: one paragraph of an event's description. */
export type RichText = { text: string; href?: string }[]

/** An account event as JSON (dates are ISO strings), as /api/status serves it. */
export interface AccountEvent {
  /** The record key: the last part of the atmo.rsvp link. */
  rkey: string
  name: string
  starts: string
  ends: string
  /** Where, as people read it: "401 Richmond Street West, Toronto", or "Online". */
  place: string
  /** The address to find on the map, or null (online, or no address given). */
  address: string | null
  coords: [number, number] | null
  description: RichText[]
  /** The event's atmo.rsvp page, where people RSVP. */
  url: string | null
}

/* The record, as far as it's used here. Every field is optional: it's someone else's data. */
interface Facet {
  index?: { byteStart?: number; byteEnd?: number }
  features?: { $type?: string; uri?: string; did?: string }[]
}
interface Location {
  $type?: string
  name?: string
  street?: string
  locality?: string
  latitude?: string | number
  longitude?: string | number
}
export interface CalendarRecord {
  name?: string
  description?: string
  facets?: Facet[]
  startsAt?: string
  endsAt?: string
  mode?: string
  status?: string
  locations?: Location[]
  createdWith?: string
}

/** How long an event with no end time is shown for. */
const DEFAULT_LENGTH_MS = 2 * 3600e3
/** Not shown: the event isn't happening on its date. */
const HIDDEN_STATUS = /#(cancelled|postponed)$/
/** A web address in plain text: https://… or www.… */
const BARE_URL = /\b(?:https:\/\/|www\.)[^\s<>]+/gi

/** atmo.rsvp writes "Richmond Street West 401"; people read "401 Richmond Street West". */
export const streetFirst = (s: string): string => s.trim().replace(/^(\D.*?)\s+(\d+[a-z]?)$/i, '$2 $1')

/** A description and its facets → paragraphs, with links (and @mentions, to their Bluesky profile). Other text stays plain. */
export function richText(text: string, facets: Facet[] = []): RichText[] {
  const bytes = new TextEncoder().encode(text)
  const dec = new TextDecoder()
  const marks = facets
    .map((f) => {
      const feature = f.features?.find((x) => x.$type === 'app.bsky.richtext.facet#link' || x.$type === 'app.bsky.richtext.facet#mention')
      const href = feature?.uri ? safeUrl(feature.uri) : feature?.did ? `https://bsky.app/profile/${encodeURIComponent(feature.did)}` : null
      return { start: f.index?.byteStart ?? -1, end: f.index?.byteEnd ?? -1, href }
    })
    .filter((m): m is { start: number; end: number; href: string } => !!m.href?.startsWith('https://') && m.start >= 0 && m.end > m.start && m.end <= bytes.length)
    .sort((a, b) => a.start - b.start)

  // Split into runs of text, each either plain or a link.
  const runs: { text: string; href?: string }[] = []
  let at = 0
  for (const m of marks) {
    if (m.start < at) continue // overlaps the one before
    if (m.start > at) runs.push({ text: dec.decode(bytes.slice(at, m.start)) })
    runs.push({ text: dec.decode(bytes.slice(m.start, m.end)), href: m.href })
    at = m.end
  }
  if (at < bytes.length) runs.push({ text: dec.decode(bytes.slice(at)) })

  // Addresses typed without a link facet ("www.cycleto.ca/…") become links too.
  const linked = runs.flatMap((r) => {
    if (r.href) return [r]
    const out: { text: string; href?: string }[] = []
    let last = 0
    for (const m of r.text.matchAll(BARE_URL)) {
      const shown = m[0].replace(/[.,;:!?)'"]+$/, '')
      const href = safeUrl(shown.startsWith('www.') ? `https://${shown}` : shown)
      if (!href?.startsWith('https://')) continue
      out.push({ text: r.text.slice(last, m.index) }, { text: shown, href })
      last = m.index + shown.length
    }
    out.push({ text: r.text.slice(last) })
    return out.filter((x) => x.text)
  })

  // Then into paragraphs at blank lines. A single line break becomes a space.
  const paras: RichText[] = [[]]
  for (const r of linked) {
    if (r.href) { paras[paras.length - 1].push(r); continue }
    r.text.split(/\n\s*\n/).forEach((chunk, i) => {
      if (i > 0) paras.push([])
      const t = chunk.replace(/\s*\n\s*/g, ' ')
      if (t) paras[paras.length - 1].push({ text: t })
    })
  }
  return paras
    .map((p) => {
      if (p.length && !p[0].href) p[0] = { text: p[0].text.trimStart() }
      const last = p.length - 1
      if (last >= 0 && !p[last].href) p[last] = { text: p[last].text.trimEnd() }
      return p.filter((r) => r.text)
    })
    .filter((p) => p.length)
}

function placeOf(rec: CalendarRecord): Pick<AccountEvent, 'place' | 'address' | 'coords'> {
  const locs = rec.locations || []
  const addr = locs.find((l) => l.$type === 'community.lexicon.location.address' && l.street)
  const geo = locs.find((l) => l.$type === 'community.lexicon.location.geo')
  const lat = Number(geo?.latitude)
  const lng = Number(geo?.longitude)
  const coords: [number, number] | null = geo && Number.isFinite(lat) && Number.isFinite(lng) ? [lat, lng] : null
  const street = addr?.street ? streetFirst(addr.street) : ''
  const address = street ? [street, addr?.locality].filter(Boolean).join(', ') : null
  const place = [addr?.name || geo?.name, address].filter(Boolean).join(', ')
  if (place) return { place, address, coords }
  return { place: rec.mode?.endsWith('#virtual') ? 'Online' : 'Place to be announced', address: null, coords }
}

/** One record → an event, or null if it's incomplete, cancelled or postponed, or ended before `now`. */
export function toAccountEvent(repo: string, uri: string, rec: CalendarRecord, now = Date.now()): AccountEvent | null {
  const rkey = uri.split('/').pop() || ''
  const name = String(rec.name || '').trim()
  const starts = Date.parse(rec.startsAt || '')
  if (!rkey || !name || !Number.isFinite(starts) || HIDDEN_STATUS.test(rec.status || '')) return null
  const endsAt = Date.parse(rec.endsAt || '')
  const ends = Number.isFinite(endsAt) && endsAt > starts ? endsAt : starts + DEFAULT_LENGTH_MS
  if (ends <= now) return null
  const atmo = /^https:\/\/atmo\.rsvp\b/.test(rec.createdWith || '')
  return {
    rkey,
    name,
    starts: new Date(starts).toISOString(),
    ends: new Date(ends).toISOString(),
    ...placeOf(rec),
    description: richText(String(rec.description || ''), rec.facets),
    url: atmo ? `https://atmo.rsvp/p/${repo}/e/${encodeURIComponent(rkey)}` : null,
  }
}

/**
 * The account's events that haven't ended, soonest first. `xrpc` is the base of an API that serves
 * com.atproto.repo.listRecords for the account: its own PDS (the Worker finds it), or https://bsky.social/xrpc,
 * which answers for every account Bluesky hosts.
 */
export async function loadAccountEvents(repo: string, xrpc: string, now = Date.now()): Promise<AccountEvent[]> {
  const qs = new URLSearchParams({ repo, collection: CALENDAR_EVENT, limit: '100' })
  const r = await fetch(`${xrpc}/com.atproto.repo.listRecords?${qs}`, { signal: AbortSignal.timeout(15000) })
  if (!r.ok) throw new Error(`events: HTTP ${r.status}`)
  const d = (await r.json()) as { records?: { uri?: string; value?: CalendarRecord }[] }
  return (d.records || [])
    .map((x) => (x.uri && x.value ? toAccountEvent(repo, x.uri, x.value, now) : null))
    .filter((e) => e !== null)
    .sort((a, b) => a.starts.localeCompare(b.starts) || a.ends.localeCompare(b.ends))
}
