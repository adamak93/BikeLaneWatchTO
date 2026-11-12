/* Removal work: City permits (from the Worker) plus CONFIG.ACTIVE_WORKS, merged and placed on the street
 * network. Ported from loadWorks() in site/js/map/works.js (the drawing is now WorksLayer). */
import type { ActiveWork } from '../constants/config'
import { streetBetween } from '../lib/vector-map'
import type { RawWork, Work, WorkStatus } from '../types/works'
import { toLocalInput } from '../utils/time'

/** Same street and the same two cross streets, in either order. */
function sameStretch(a: RawWork, b: RawWork): boolean {
  const n = (x: string | undefined) => String(x || '').toLowerCase().replace(/[^a-z0-9]/g, '')
  return n(a.street) === n(b.street) && [n(a.from), n(a.to)].sort().join('|') === [n(b.from), n(b.to)].sort().join('|')
}

const todayToronto = () => toLocalInput(new Date()).slice(0, 10)

export function workStatus(w: RawWork, now = Date.now()): WorkStatus {
  if (!w.permit) { // hand-entered: whole days
    const today = todayToronto()
    return w.end && w.end < today ? 'ended' : w.start && w.start > today ? 'planned' : 'active'
  }
  if (w.status === 'ended' || (w.end && Date.parse(w.end) < now)) return 'ended'
  return w.start && Date.parse(w.start) > now ? 'planned' : 'active'
}

/**
 * Merges and places removal work, underway first, then scheduled, then ended. A hand-entered stretch that
 * matches a City permit becomes one entry: the permit's dates and shape, plus the hand-written details and
 * news link. Hand-entered work disappears after its end date; stretches whose cross streets can't be found
 * are left out (with a console warning).
 */
export async function placeWorks(permits: RawWork[], manual: ActiveWork[]): Promise<Work[]> {
  const hand: RawWork[] = manual.map((w, i) => ({ ...w, id: `works-${i + 1}`, title: w.title || `${w.street}: ${w.from} to ${w.to}` }))
  const merged = permits.map((p) => {
    const m = hand.find((w) => sameStretch(w, p))
    return m ? { ...p, details: m.details || p.details, news: m.source, title: m.title || p.title } : p
  })
  const all = [...merged, ...hand.filter((w) => !permits.some((p) => sameStretch(w, p)))]

  const placed = await Promise.all(all.map(async (w): Promise<Work | null> => {
    const status = workStatus(w)
    if (status === 'ended' && !w.permit) return null
    const latlngs = w.latlngs && w.latlngs.length > 1 ? w.latlngs : await streetBetween(w.street, w.from, w.to).catch(() => null)
    if (!latlngs) {
      console.warn('Removal work: could not find', `${w.street} between ${w.from} and ${w.to}`)
      return null
    }
    return { ...w, title: w.title || `${w.street}: ${w.from} to ${w.to}`, status, latlngs }
  }))

  const order: Record<WorkStatus, number> = { active: 0, planned: 1, ended: 2 }
  return placed.filter((w): w is Work => w !== null).sort((a, b) => order[a.status] - order[b.status])
}
