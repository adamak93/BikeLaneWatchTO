/* Offline street lookup: "Bloor & Spadina" → coordinates, and the stretch of a street between two cross
 * streets. Works from the basemap, so it needs no network once that has loaded.
 */
import type { LatLng } from '../../types/geo'
import { basemapRevision, basemapSettled, project, streetLines, unproject } from './basemap'
import { nearestOnFlatLine, nearestOnSegment, segmentIntersection, type LineHit } from './geometry'
import type { Point, StreetLine } from './types'

const ABBR: Record<string, string> = {
  street: 'st', avenue: 'ave', av: 'ave', road: 'rd', boulevard: 'blvd', drive: 'dr', crescent: 'cres', place: 'pl',
  court: 'crt', ct: 'crt', parkway: 'pkwy', lane: 'ln', square: 'sq', gardens: 'gdns', terrace: 'terr', circle: 'circ',
  highway: 'hwy', trail: 'trl', west: 'w', east: 'e', north: 'n', south: 's',
}

/** "Bloor Street West" and "bloor st. w" → "bloor st w". */
const normalize = (s: string): string =>
  s.toLowerCase().replace(/[.,'’]/g, '').replace(/\s+/g, ' ').trim().split(' ').map((w) => ABBR[w] || w).join(' ')

let index = { revision: -1, byName: new Map<string, StreetLine[]>() }

/** Lines with that name: the exact name first, then longer ones ("Spadina" → Spadina Ave, Spadina Rd). */
function streetsNamed(q: string): StreetLine[] {
  if (index.revision !== basemapRevision()) {
    const byName = new Map<string, StreetLine[]>()
    for (const ln of streetLines()) {
      const k = normalize(ln.name)
      const a = byName.get(k)
      if (a) a.push(ln)
      else byName.set(k, [ln])
    }
    index = { revision: basemapRevision(), byName }
  }
  const key = normalize(q)
  if (!key) return []
  const out = [...(index.byName.get(key) || [])]
  for (const [k, lines] of index.byName) if (k.startsWith(`${key} `)) out.push(...lines)
  return out
}

/** Where two streets meet, or null if they don't (within about 60 m). */
export async function findIntersection(a: string, b: string): Promise<LatLng | null> {
  await basemapSettled()
  const A = streetsNamed(a), B = streetsNamed(b)
  if (!A.length || !B.length) return null
  // Fallback when the lines don't actually cross: the nearest approach within 15 map units (60 m).
  let best: Point | null = null
  let bestD = 15
  for (const la of A) {
    for (const lb of B) {
      const [ax0, ay0, ax1, ay1] = la.bbox, [bx0, by0, bx1, by1] = lb.bbox
      if (ax0 > bx1 + 15 || bx0 > ax1 + 15 || ay0 > by1 + 15 || by0 > ay1 + 15) continue
      const p = la.pts, q = lb.pts
      for (let i = 2; i < p.length; i += 2) {
        for (let j = 2; j < q.length; j += 2) {
          const hit = segmentIntersection(p[i - 2], p[i - 1], p[i], p[i + 1], q[j - 2], q[j - 1], q[j], q[j + 1])
          if (hit) return unproject(hit[0], hit[1])
          // T-junctions: one street ends at (or just short of) the other after simplification.
          const probes: number[][] = [
            [p[i], p[i + 1], q[j - 2], q[j - 1], q[j], q[j + 1]],
            [q[j], q[j + 1], p[i - 2], p[i - 1], p[i], p[i + 1]],
          ]
          if (i === 2) probes.push([p[0], p[1], q[j - 2], q[j - 1], q[j], q[j + 1]]) // first vertices too
          if (j === 2) probes.push([q[0], q[1], p[i - 2], p[i - 1], p[i], p[i + 1]])
          for (const [px, py, sx, sy, ex, ey] of probes) {
            const [nx, ny] = nearestOnSegment(px, py, sx, sy, ex, ey)
            const d = Math.hypot(px - nx, py - ny)
            if (d < bestD) { bestD = d; best = [nx, ny] }
          }
        }
      }
    }
  }
  return best ? unproject(best[0], best[1]) : null
}

/** Points along `street` from where it crosses `from` to where it crosses `to`, or null if either isn't found. */
export async function streetBetween(street: string, from: string, to: string): Promise<LatLng[] | null> {
  const A = await findIntersection(street, from)
  const B = await findIntersection(street, to)
  if (!A || !B) return null
  const pa = project(A[0], A[1]), pb = project(B[0], B[1])

  let best: { ln: StreetLine; na: LineHit; nb: LineHit; score: number } | null = null
  for (const ln of streetsNamed(street)) {
    const na = nearestOnFlatLine(ln.pts, pa[0], pa[1])
    const nb = nearestOnFlatLine(ln.pts, pb[0], pb[1])
    if (!best || na.d + nb.d < best.score) best = { ln, na, nb, score: na.d + nb.d }
  }
  if (!best || best.score > 30) return [A, B] // the street is split oddly: fall back to a straight line

  let { na, nb } = best
  let flip = false
  if (na.i > nb.i || (na.i === nb.i && na.t > nb.t)) { [na, nb] = [nb, na]; flip = true }
  const p = best.ln.pts
  const out: Point[] = [na.pt]
  for (let k = na.i + 1; k <= nb.i; k++) out.push([p[2 * k], p[2 * k + 1]])
  out.push(nb.pt)
  if (flip) out.reverse()
  return out.map(([x, y]) => unproject(x, y))
}
