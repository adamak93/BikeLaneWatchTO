/* Events the site's Bluesky account made on atmo.rsvp (src/lib/bluesky/events.ts), as the same kind of event as
 * the files in src/content/events/. Normally from the Worker's /api/status; if that's missing or stale (local dev),
 * this browser reads them itself. ?demo shows a sample instead.
 */
import { CONFIG } from '../constants/config'
import { DEMO } from '../constants/mode'
import { loadAccountEvents, type AccountEvent } from '../lib/bluesky/events'
import type { UpcomingEvent } from '../types/event'
import { demoAccountEvents } from './demo'
import { geocode } from './geocode'
import { EVENTS_STALE_MIN, fresh, loadStatus } from './status'

/** Answers listRecords for every account Bluesky hosts (the logged-out app API doesn't). */
const BSKY_REPOS = 'https://bsky.social/xrpc'

/** The account's events that haven't ended. Throws if they can't be read. */
export async function fetchAccountEvents(): Promise<AccountEvent[]> {
  if (DEMO) return demoAccountEvents()
  if (!CONFIG.EVENTS_ACCOUNT) return []
  const st = await loadStatus()
  if (fresh(st?.events, EVENTS_STALE_MIN)) return st.events.data.items
  return loadAccountEvents(CONFIG.EVENTS_ACCOUNT, BSKY_REPOS)
}

/** Finds each event's address on the map (cached in this browser). One that can't be found has no pin.
 * One at a time, so geocode() keeps Nominatim to one request a second. */
export async function placeEvents(list: UpcomingEvent[]): Promise<UpcomingEvent[]> {
  const out: UpcomingEvent[] = []
  for (const ev of list) {
    const g = ev.coords || !ev.address ? null : await geocode(ev.address)
    out.push(g ? { ...ev, coords: g.coords } : ev)
  }
  return out
}
