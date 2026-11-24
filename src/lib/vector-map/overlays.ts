/* Things drawn on top of the basemap: point markers (reports, cameras, event pins, "you are here") and
 * lines (removal work, City work). Both can have a popup, a tooltip and click handlers.
 */
import type { LatLng } from '../../types/geo'
import { project, unproject } from './basemap'
import { distanceToPolyline, pointAlong } from './geometry'
import { svgEl } from './svg'
import type { Point } from './types'

/** HTML for a popup, or a function that builds it when it opens (so it's always current). Callers
 * must escape anything that came from outside. Null/undefined from the function: no popup. */
export type PopupContent = string | (() => string | null | undefined)

/** A named group of overlays, drawn in the order the layers were created. */
export interface Layer {
  g: SVGGElement
  overlays: Set<Overlay>
  visible: boolean
}

/** What overlays need from the map they're on. VectorMap implements it. */
export interface OverlayHost {
  /** Current scale (pixels per map unit). */
  readonly scale: number
  register(o: Overlay): void
  openPopup(o: Overlay): void
  /** Closes the popup if it belongs to `o`. */
  closePopup(o?: Overlay): void
  showTip(o: Overlay): void
  /** Hides the tooltip if it belongs to `o`. */
  hideTip(o?: Overlay): void
  overlayMoved(o: Overlay): void
  overlayRemoved(o: Overlay): void
}

export abstract class Overlay {
  readonly host: OverlayHost
  readonly layer: Layer
  readonly el: SVGGElement
  /** Optional: lets the map find it again with overlayById(), e.g. to open its popup from a list. */
  readonly id: string | undefined
  /** Where the popup and tooltip point at, in map units. */
  x = 0
  y = 0
  protected latlng: LatLng = [0, 0]
  popup: PopupContent | null = null
  tip: string | null = null
  private readonly clickHandlers: ((o: Overlay) => void)[] = []

  constructor(host: OverlayHost, layer: Layer, baseClass: string, o: { className?: string; title?: string; id?: string }) {
    this.host = host
    this.layer = layer
    this.id = o.id
    this.el = svgEl('g', { class: o.className ? `${baseClass} ${o.className}` : baseClass }, layer.g)
    if (o.title) svgEl('title', {}, this.el).textContent = o.title
    host.register(this)
  }

  /** How far above its point (in pixels) the popup and tooltip sit, so they don't cover it. */
  abstract get anchorOffset(): number

  getLatLng(): LatLng { return this.latlng }
  bindPopup(content: PopupContent): this { this.popup = content; return this }
  bindTooltip(text: string): this { this.tip = text; return this }
  openPopup(): this { this.host.openPopup(this); return this }
  closePopup(): this { this.host.closePopup(this); return this }
  openTooltip(): this { this.host.showTip(this); return this }
  closeTooltip(): this { this.host.hideTip(this); return this }
  on(_event: 'click', fn: (o: Overlay) => void): this { this.clickHandlers.push(fn); return this }
  /** Runs the click handlers (the map calls this on a tap). */
  click(): void { this.clickHandlers.forEach((fn) => fn(this)) }
  remove(): void { this.host.overlayRemoved(this) }
}

export interface MarkerOptions {
  /** circle (default), pin (events), or me ("you are here"). */
  shape?: 'circle' | 'pin' | 'me'
  /** Circle radius in pixels. Default 8. */
  r?: number
  fill?: string
  stroke?: string
  strokeWidth?: number
  fillOpacity?: number
  /** stroke-dasharray, like '4 4'. */
  dash?: string | null
  className?: string
  /** Native hover text (SVG <title>). */
  title?: string
  /** An emoji drawn inside a pin. */
  glyph?: string | null
  /** Find it later with map.overlayById(id). */
  id?: string
}

const DEFAULT_FILL = '#e8501a'

/** A point that stays the same size on screen at every zoom. */
export class Marker extends Overlay {
  readonly options: MarkerOptions

  constructor(host: OverlayHost, layer: Layer, latlng: LatLng, o: MarkerOptions = {}) {
    super(host, layer, 'vm-mk', o)
    this.options = o
    drawMarker(this.el, o)
    this.setLatLng(latlng)
  }

  get anchorOffset(): number {
    const o = this.options
    return o.shape === 'pin' ? (o.glyph ? 34 : 24) : o.r || 8
  }

  setLatLng(ll: LatLng): this {
    this.latlng = ll
    ;[this.x, this.y] = project(ll[0], ll[1])
    this.rescale(this.host.scale)
    this.host.overlayMoved(this)
    return this
  }

  /** Undoes the map's zoom on this marker, so it keeps its pixel size. */
  rescale(s: number): void {
    this.el.setAttribute('transform', `translate(${this.x} ${this.y}) scale(${1 / s})`)
  }
}

function drawMarker(g: SVGGElement, o: MarkerOptions): void {
  if (o.shape === 'pin') {
    // A pin with an emoji (like 🎤 for a talk) is drawn 1.4× bigger, so the emoji can be read.
    const pin = o.glyph ? svgEl('g', { transform: 'scale(1.4)' }, g) : g
    svgEl('path', { d: 'M0 0C-2-6-11-12-11-21a11 11 0 1 1 22 0c0 9-9 15-11 21z', style: `fill:${o.fill || DEFAULT_FILL};stroke:#fff;stroke-width:2` }, pin)
    if (o.glyph) {
      svgEl('circle', { cy: -21, r: 9, fill: '#fff' }, pin)
      // fill: the map's <svg> sets fill:none, which would hide the text
      const text = svgEl('text', { y: -20.5, 'text-anchor': 'middle', 'dominant-baseline': 'central', style: 'font-size:12px;fill:#000;pointer-events:none' }, pin)
      text.textContent = o.glyph
    } else {
      svgEl('circle', { cy: -21, r: 4, fill: '#fff' }, pin)
    }
  } else if (o.shape === 'me') {
    svgEl('circle', { r: 18, style: 'fill:#3b82f6;opacity:.18' }, g)
    svgEl('circle', { r: 7, style: 'fill:#3b82f6;stroke:#fff;stroke-width:3' }, g)
  } else {
    const r = o.r || 8
    svgEl('circle', { r: Math.max(r + 6, 14), fill: 'transparent' }, g) // a generous tap target
    const fill = o.fill || DEFAULT_FILL
    svgEl('circle', {
      r,
      style: `fill:${fill};fill-opacity:${o.fillOpacity ?? 0.85};stroke:${o.stroke || fill};stroke-width:${o.strokeWidth ?? 2}${o.dash ? `;stroke-dasharray:${o.dash}` : ''}`,
    }, g)
  }
}

export interface LineOptions {
  /** Styles the line (map.css): vm-works, vm-planned, vm-ended, vm-city, vm-removed. */
  className?: string
  title?: string
  /** Find it later with map.overlayById(id). */
  id?: string
}

/** A line drawn in map units (it scales with the map). Styled by CSS as three paths: a wide invisible
 * hit area, a casing and the line itself. */
export class Line extends Overlay {
  readonly latlngs: LatLng[]
  readonly pts: Point[]

  constructor(host: OverlayHost, layer: Layer, latlngs: LatLng[], o: LineOptions = {}) {
    super(host, layer, 'vm-mk vm-line', o)
    this.latlngs = latlngs
    this.pts = latlngs.map((ll) => project(ll[0], ll[1]))
    const d = `M${this.pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}`
    for (const cls of ['hit', 'casing', 'main']) svgEl('path', { class: cls, d }, this.el)
    // The popup points at the halfway point along the line.
    ;[this.x, this.y] = pointAlong(this.pts, 0.5)
    this.latlng = unproject(this.x, this.y)
  }

  get anchorOffset(): number { return 4 }

  /** Distance from a point (map units) to the line. */
  distanceTo(x: number, y: number): number { return distanceToPolyline(this.pts, x, y) }
}
