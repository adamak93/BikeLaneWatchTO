/* The offline street lookup, run against the real basemap in public/basemap/. */
import { beforeAll, describe, expect, it } from 'vitest'
import { CONFIG } from '../src/constants/config'
import { findIntersection, streetBetween } from '../src/lib/vector-map'
import type { LatLng } from '../src/types/geo'
import { lineKm, loadMapFromPublic, near } from './helpers'

beforeAll(loadMapFromPublic)

const KNOWN: [string, string, LatLng][] = [
  ['Bloor St W', 'Spadina Ave', [43.6667, -79.4038]],
  ['Yonge St', 'Davisville Ave', [43.6981, -79.3968]],
  ['University Ave', 'College St', [43.6598, -79.3904]],
  ['Bloor', 'Islington', [43.6449, -79.5236]],
  ['Queen St W', 'Spadina', [43.6487, -79.3963]],
  ["Queen's Park", 'Hoskin Ave', [43.665, -79.394]],
]

describe('map', () => {
  it('intersections resolve offline to the right place (±75 m)', async () => {
    for (const [a, b, want] of KNOWN) {
      const got = await findIntersection(a, b)
      expect(got && near(got, want, 75), `${a} & ${b} → ${got ? got.map((v) => v.toFixed(5)) : 'null'}`).toBe(true)
    }
    expect(await findIntersection('Foo St', 'Bar Ave'), 'nonsense street resolved').toBeNull()
  })

  it.each(CONFIG.ACTIVE_WORKS.map((w) => [`${w.street}: ${w.from} → ${w.to}`, w] as const))(
    'ACTIVE_WORKS can be placed: %s', async (_, w) => {
      const pts = await streetBetween(w.street, w.from, w.to)
      expect(pts && pts.length >= 2, `can't find ${w.street} between ${w.from} and ${w.to}: check the spelling against the City's street names`).toBe(true)
      const km = lineKm(pts!)
      expect(km > 0.05 && km < 15, `${km.toFixed(2)} km: wrong cross street?`).toBe(true)
    },
  )

  it.each(CONFIG.REMOVED_LANES.map((r) => [`${r.street}: ${r.from} → ${r.to}`, r] as const))(
    'REMOVED_LANES can be placed: %s', async (_, r) => {
      const pts = await streetBetween(r.street, r.from, r.to)
      expect(pts && pts.length >= 2, `can't find ${r.street} between ${r.from} and ${r.to}: check the spelling against the City's street names`).toBe(true)
      const km = lineKm(pts!)
      expect(km > 0.05 && km < 15, `${km.toFixed(2)} km: wrong cross street?`).toBe(true)
    },
  )
})
