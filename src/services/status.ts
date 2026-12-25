/* /api/status from the site's Cloudflare Worker (worker/index.js): Bluesky reports and City permits,
 * saved on a timer. Callers that ask within a few seconds of each other share one request.
 * Without the Worker (local dev) it resolves to null.
 */
import type { Status, StatusPart } from '../types/status'

let pending: Promise<Status | null> | null = null
let pendingAt = 0

export function loadStatus(): Promise<Status | null> {
  if (pending && Date.now() - pendingAt < 5000) return pending
  pendingAt = Date.now()
  pending = fetch('/api/status', { cache: 'no-cache' })
    // A missing endpoint comes back as the page itself (the single-page-app fallback), so check it's JSON.
    .then((r) => (r.ok && /json/.test(r.headers.get('content-type') || '') ? (r.json() as Promise<Status>) : null))
    .catch(() => null)
  return pending
}

/* How old (in minutes) each part of /api/status can be before it's treated as stuck. The Worker saves at
 * least every 15 min (Bluesky) and 60 min (events, permits): HEARTBEAT_MS in worker/index.js. These allow a
 * missed run or so on top of that. */
export const BLUESKY_STALE_MIN = 20
export const EVENTS_STALE_MIN = 90
export const PERMITS_STALE_MIN = 120

/** Has data, checked within `minutes` (BLUESKY_STALE_MIN or PERMITS_STALE_MIN). Anything older means the
 * Worker is stuck and the data shouldn't be trusted. */
export function fresh<T>(part: StatusPart<T> | undefined, minutes: number): part is StatusPart<T> & { data: T } {
  return !!part?.data && Date.now() - Date.parse(part.checked) < minutes * 60e3
}
