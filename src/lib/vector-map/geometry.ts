/* Plain 2D geometry in map units. No DOM, no state. */
import type { Bbox, Point } from './types'

/** Bounding box of a flat [x0, y0, x1, y1, …] list. */
export function bboxOf(p: number[]): Bbox {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (let i = 0; i < p.length; i += 2) {
    x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i])
    y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1])
  }
  return [x0, y0, x1, y1]
}

/** Where segment A–B crosses segment C–D, or null. */
export function segmentIntersection(
  ax: number, ay: number, bx: number, by: number,
  cx: number, cy: number, dx: number, dy: number,
): Point | null {
  const r1 = bx - ax, r2 = by - ay, s1 = dx - cx, s2 = dy - cy
  const den = r1 * s2 - r2 * s1
  if (!den) return null
  const t = ((cx - ax) * s2 - (cy - ay) * s1) / den
  const u = ((cx - ax) * r2 - (cy - ay) * r1) / den
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [ax + t * r1, ay + t * r2] : null
}

/** How far along A–B (0…1) the point nearest P is. */
function projectT(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay
  const L = dx * dx + dy * dy
  return L ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L)) : 0
}

/** The point on segment A–B nearest P. */
export function nearestOnSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): Point {
  const t = projectT(px, py, ax, ay, bx, by)
  return [ax + t * (bx - ax), ay + t * (by - ay)]
}

export interface LineHit {
  /** Distance from the point to the line. */
  d: number
  /** Segment index (between vertex i and i + 1). */
  i: number
  /** How far along that segment, 0…1. */
  t: number
  pt: Point
}

/** The point on a flat [x0, y0, x1, y1, …] polyline nearest P. */
export function nearestOnFlatLine(p: number[], px: number, py: number): LineHit {
  let best: LineHit = { d: Infinity, i: 0, t: 0, pt: [p[0], p[1]] }
  for (let i = 0; i + 3 < p.length; i += 2) {
    const ax = p[i], ay = p[i + 1], bx = p[i + 2], by = p[i + 3]
    const t = projectT(px, py, ax, ay, bx, by)
    const x = ax + t * (bx - ax), y = ay + t * (by - ay)
    const d = Math.hypot(px - x, py - y)
    if (d < best.d) best = { d, i: i / 2, t, pt: [x, y] }
  }
  return best
}

/** Distance from P to a polyline. */
export function distanceToPolyline(pts: Point[], px: number, py: number): number {
  let best = Infinity
  for (let i = 1; i < pts.length; i++) {
    const [x, y] = nearestOnSegment(px, py, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1])
    best = Math.min(best, Math.hypot(px - x, py - y))
  }
  return best
}

/** The point `fraction` (0…1) of the way along a polyline, by length. */
export function pointAlong(pts: Point[], fraction: number): Point {
  const seg: number[] = []
  let total = 0
  for (let i = 1; i < pts.length; i++) {
    const L = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
    seg.push(L)
    total += L
  }
  const target = total * fraction
  let acc = 0
  for (let i = 0; i < seg.length; i++) {
    if (acc + seg[i] >= target) {
      const t = seg[i] ? (target - acc) / seg[i] : 0
      return [pts[i][0] + t * (pts[i + 1][0] - pts[i][0]), pts[i][1] + t * (pts[i + 1][1] - pts[i][1])]
    }
    acc += seg[i]
  }
  return pts[0]
}
