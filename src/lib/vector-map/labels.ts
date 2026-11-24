/* Street name labels: where each name could go (worked out once per basemap file), and which of those
 * fit on screen right now without overlapping.
 */
import { basemapRevision, streetLines } from './basemap'

/** Per road class: draw order (lower wins), spacing between repeats (map units), and the coarsest
 * map-units-per-pixel it appears at (bigger roads are labelled further out). */
const LABEL: Record<string, { rank: number; every: number; mpp: number }> = {
  x: { rank: 0, every: 500, mpp: 30 },
  a: { rank: 1, every: 180, mpp: 22 },
  m: { rank: 2, every: 160, mpp: 12 },
  c: { rank: 3, every: 150, mpp: 6 },
  l: { rank: 4, every: 150, mpp: 3.2 },
}

/** City abbreviations that read oddly on a map. */
export const displayName = (n: string): string =>
  n.replace(/^F G Gardiner Xy/, 'Gardiner Expy').replace(/^Don Valley Pkwy/, 'DVP').replace(/\bXy\b/, 'Expy')

export interface LabelCandidate {
  x: number
  y: number
  /** Degrees, kept between -90 and 90 so text never reads upside down. */
  ang: number
  name: string
  rank: number
  mpp: number
  /** Length of the street line, so longer streets win ties. */
  len: number
}

let cache = { revision: -1, list: [] as LabelCandidate[] }

function candidates(): LabelCandidate[] {
  if (cache.revision === basemapRevision()) return cache.list
  const out: LabelCandidate[] = []
  for (const ln of streetLines()) {
    const cfg = LABEL[ln.cls]
    if (!cfg) continue
    const p = ln.pts
    const segs: number[] = []
    let total = 0
    for (let i = 2; i < p.length; i += 2) {
      const L = Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1])
      segs.push(L)
      total += L
    }
    if (total < 25) continue
    const n = Math.max(1, Math.floor(total / cfg.every))
    for (let k = 0; k < n; k++) {
      const target = (total * (k + 0.5)) / n
      let acc = 0
      for (let i = 0; i < segs.length; i++) {
        if (acc + segs[i] >= target) {
          const t = segs[i] ? (target - acc) / segs[i] : 0
          const dx = p[2 * i + 2] - p[2 * i], dy = p[2 * i + 3] - p[2 * i + 1]
          let ang = (Math.atan2(dy, dx) * 180) / Math.PI
          if (ang > 90) ang -= 180
          else if (ang < -90) ang += 180
          out.push({ x: p[2 * i] + t * dx, y: p[2 * i + 1] + t * dy, ang, name: ln.name, rank: cfg.rank, mpp: cfg.mpp, len: total })
          break
        }
        acc += segs[i]
      }
    }
  }
  out.sort((a, b) => a.rank - b.rank || b.len - a.len)
  cache = { revision: basemapRevision(), list: out }
  return out
}

export interface LabelView {
  /** Centre, in map units. */
  cx: number
  cy: number
  /** Pixels per map unit. */
  s: number
  /** Map units per pixel. */
  mpp: number
  W: number
  H: number
}

const GRID = 64 // collision grid cell, in pixels
const SAME_NAME_GAP = 280 // pixels between repeats of the same name

/** The labels to draw for this view: in view, zoomed in enough, not overlapping, at most `max`. */
export function placeLabels(v: LabelView, max = 160): LabelCandidate[] {
  const pad = 60 / v.s
  const x0 = v.cx - v.W / 2 / v.s - pad, x1 = v.cx + v.W / 2 / v.s + pad
  const y0 = v.cy - v.H / 2 / v.s - pad, y1 = v.cy + v.H / 2 / v.s + pad
  const grid = new Map<string, number[][]>()
  const byName = new Map<string, [number, number][]>()
  const placed: LabelCandidate[] = []

  for (const c of candidates()) {
    if (v.mpp > c.mpp || c.x < x0 || c.x > x1 || c.y < y0 || c.y > y1) continue
    const sx = (c.x - v.cx) * v.s + v.W / 2, sy = (c.y - v.cy) * v.s + v.H / 2
    const prev = byName.get(c.name)
    if (prev?.some(([px, py]) => Math.hypot(px - sx, py - sy) < SAME_NAME_GAP)) continue

    // The rotated label's screen-space bounding box.
    const w = c.name.length * 6.6 + 8, h = 14, r = (c.ang * Math.PI) / 180
    const bw = Math.abs(w * Math.cos(r)) + Math.abs(h * Math.sin(r))
    const bh = Math.abs(w * Math.sin(r)) + Math.abs(h * Math.cos(r))
    const box = [sx - bw / 2, sy - bh / 2, sx + bw / 2, sy + bh / 2]

    const cells: string[] = []
    let hit = false
    for (let gx = Math.floor(box[0] / GRID); gx <= Math.floor(box[2] / GRID) && !hit; gx++) {
      for (let gy = Math.floor(box[1] / GRID); gy <= Math.floor(box[3] / GRID) && !hit; gy++) {
        const k = `${gx},${gy}`
        cells.push(k)
        hit = (grid.get(k) || []).some((b) => b[0] < box[2] && b[2] > box[0] && b[1] < box[3] && b[3] > box[1])
      }
    }
    if (hit) continue

    for (const k of cells) {
      const a = grid.get(k)
      if (a) a.push(box)
      else grid.set(k, [box])
    }
    if (prev) prev.push([sx, sy])
    else byName.set(c.name, [[sx, sy]])
    placed.push(c)
    if (placed.length >= max) break
  }
  return placed
}
