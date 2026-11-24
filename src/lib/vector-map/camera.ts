/* What part of the city is in view: centre and scale, the limits on both, and smooth moves between views.
 * Knows nothing about the DOM: whoever owns it passes the size in and redraws on `onChange`.
 *
 * Zoom numbers match web-map conventions (16 ≈ street level) so callers can think in familiar units.
 * Internally the scale `s` is pixels per map unit.
 */
import type { LatLng } from '../../types/geo'
import { project, projection, worldBounds } from './basemap'
import type { Point } from './types'

/** Metres per pixel at zoom 0, at Toronto's latitude. */
const MPP_Z0 = 156543.03392 * Math.cos((43.7 * Math.PI) / 180)
const MAX_ZOOM = 19

/** Visitors who asked for less motion get instant jumps instead of animations and coasting. */
export const REDUCED_MOTION = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

export interface FitOptions {
  /** Pixels to keep clear on every side. Default [40, 40]. */
  padding?: Point
  paddingTopLeft?: Point
  paddingBottomRight?: Point
  maxZoom?: number
}

const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)

export class Camera {
  /** Centre, in map units. */
  cx = 0
  cy = 0
  /** Scale: pixels per map unit. */
  s = 0.05
  /** Viewport size in pixels. 0 until the map has been laid out. */
  W = 0
  H = 0

  private anim = 0
  /** A coast's onDone, called however it ends (stopped early or slowed to a halt). */
  private settle: (() => void) | null = null
  private readonly onChange: () => void

  constructor(onChange: () => void) {
    this.onChange = onChange
  }

  // ── units
  sFromZoom(z: number): number { return (projection().q * 2 ** z) / MPP_Z0 }
  zoomFromS(s: number): number { return Math.log2((MPP_Z0 * s) / projection().q) }
  get zoom(): number { return this.zoomFromS(this.s) }
  /** Map units per pixel. */
  get mpp(): number { return projection().q / this.s }

  screenToWorld(px: number, py: number): Point {
    return [this.cx + (px - this.W / 2) / this.s, this.cy + (py - this.H / 2) / this.s]
  }
  worldToScreen(x: number, y: number): Point {
    return [(x - this.cx) * this.s + this.W / 2, (y - this.cy) * this.s + this.H / 2]
  }

  // ── limits: never zoomed out much past the whole city, never panned off it
  clampS(s: number): number {
    const [x0, y0, x1, y1] = worldBounds()
    const fit = Math.min(this.W / (x1 - x0), this.H / (y1 - y0))
    return Math.min(this.sFromZoom(MAX_ZOOM), Math.max(fit * 0.8, s))
  }
  private clampCenter(): void {
    const [x0, y0, x1, y1] = worldBounds()
    this.cx = Math.min(x1, Math.max(x0, this.cx))
    this.cy = Math.min(y1, Math.max(y0, this.cy))
  }

  /** New viewport size. The first time, the scale is set from `initialZoom`. */
  resize(W: number, H: number, initialZoom: number): void {
    const first = !this.W
    this.W = W
    this.H = H
    this.s = this.clampS(first ? this.sFromZoom(initialZoom) : this.s)
  }

  // ── instant changes
  /** Moves to a centre (map units) and scale right away, within the limits. */
  jump(cx: number, cy: number, s = this.s): void {
    this.s = this.clampS(s)
    this.cx = cx
    this.cy = cy
    this.clampCenter()
    this.onChange()
  }

  setView(latlng: LatLng, zoom?: number): void {
    const [x, y] = project(latlng[0], latlng[1])
    this.jump(x, y, zoom != null ? this.sFromZoom(zoom) : this.s)
  }

  /** Frames all the points, leaving padding clear (for the chips and the sheet on phones). */
  fitBounds(latlngs: LatLng[], o: FitOptions = {}): void {
    if (!latlngs.length || !this.W) return
    const pts = latlngs.map((ll) => project(ll[0], ll[1]))
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1])
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
    const tl = o.paddingTopLeft || o.padding || [40, 40]
    const br = o.paddingBottomRight || o.padding || [40, 40]
    const aw = Math.max(40, this.W - tl[0] - br[0])
    const ah = Math.max(40, this.H - tl[1] - br[1])
    let s = Math.min(aw / Math.max(x1 - x0, 1e-6), ah / Math.max(y1 - y0, 1e-6))
    s = this.clampS(Math.min(s, this.sFromZoom(o.maxZoom ?? 16)))
    // Shift the centre so the points sit in the middle of the unpadded area.
    this.jump((x0 + x1) / 2 + (br[0] - tl[0]) / 2 / s, (y0 + y1) / 2 + (br[1] - tl[1]) / 2 / s, s)
  }

  /** Zooms by `factor`, keeping the map point under pixel (px, py) where it is. */
  zoomAround(px: number, py: number, factor: number, animate: boolean): void {
    const [wx, wy] = this.screenToWorld(px, py)
    const ns = this.clampS(this.s * factor)
    const ncx = wx - (px - this.W / 2) / ns
    const ncy = wy - (py - this.H / 2) / ns
    if (animate) this.animateTo(ncx, ncy, ns, 250)
    else this.jump(ncx, ncy, ns)
  }

  // ── animations
  get animating(): boolean { return this.anim !== 0 }

  stop(): void {
    if (this.anim) cancelAnimationFrame(this.anim)
    this.anim = 0
    const settle = this.settle
    this.settle = null
    settle?.()
  }

  /** Glides to a centre and scale. Zoom is interpolated in log space so it feels even. */
  animateTo(cx: number, cy: number, s: number, ms = 450): void {
    this.stop()
    s = this.clampS(s)
    if (REDUCED_MOTION || !this.W) { this.jump(cx, cy, s); return }
    const from = { cx: this.cx, cy: this.cy, ls: Math.log(this.s) }
    const t0 = performance.now()
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / ms)
      const e = easeInOutCubic(t)
      this.cx = from.cx + (cx - from.cx) * e
      this.cy = from.cy + (cy - from.cy) * e
      this.s = Math.exp(from.ls + (Math.log(s) - from.ls) * e)
      this.onChange()
      this.anim = t < 1 ? requestAnimationFrame(step) : 0
    }
    this.anim = requestAnimationFrame(step)
  }

  flyTo(latlng: LatLng, zoom?: number): void {
    const [x, y] = project(latlng[0], latlng[1])
    this.animateTo(x, y, zoom != null ? this.sFromZoom(zoom) : this.s)
  }

  /** Keeps the map sliding after a flick, slowing down. `vx`, `vy` in pixels per ms. `onDone` runs when it
   * stops, including when something else (a press, the wheel, an animation) stops it early. */
  coast(vx: number, vy: number, onDone: () => void): void {
    this.stop()
    this.settle = onDone
    let last = performance.now()
    const step = (now: number) => {
      const dt = Math.min(48, now - last)
      last = now
      this.cx -= (vx * dt) / this.s
      this.cy -= (vy * dt) / this.s
      this.clampCenter()
      const friction = 0.995 ** dt
      vx *= friction
      vy *= friction
      this.onChange()
      if (Math.hypot(vx, vy) > 0.02) this.anim = requestAnimationFrame(step)
      else { this.anim = 0; this.settle = null; onDone() }
    }
    this.anim = requestAnimationFrame(step)
  }
}
