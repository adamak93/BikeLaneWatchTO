/* Bike lanes already taken out (CONFIG.REMOVED_LANES), placed on the street network. */
import type { RemovedLane as RemovedEntry } from '../constants/config'
import { streetBetween } from '../lib/vector-map'
import type { RemovedLane } from '../types/works'

/** Places each removed stretch. Stretches whose cross streets can't be found are left out (with a console warning). */
export async function placeRemoved(list: RemovedEntry[]): Promise<RemovedLane[]> {
  const placed = await Promise.all(list.map(async (r, i): Promise<RemovedLane | null> => {
    const latlngs = await streetBetween(r.street, r.from, r.to).catch(() => null)
    if (!latlngs) {
      console.warn('Removed lane: could not find', `${r.street} between ${r.from} and ${r.to}`)
      return null
    }
    return {
      id: `removed-${i + 1}`,
      title: r.title || `${r.street}: ${r.from} to ${r.to}`,
      when: r.when,
      details: r.details,
      source: r.source,
      latlngs,
    }
  }))
  return placed.filter((r): r is RemovedLane => r !== null)
}
