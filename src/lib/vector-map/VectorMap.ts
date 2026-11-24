/* VectorMap: a small SVG map of Toronto drawn from the self-hosted basemap (public/basemap/*.json).
 * No tiles and no third-party map servers: the whole city is ~250 KB, downloaded once and cached.
 *
 *   loadBasemap('/basemap/', version)
 *   const map = new VectorMap(el, { center: [lat, lng], zoom: 13, locate: true })
 *   map.marker('items', [lat, lng], { r: 10, fill: '#e8501a' }).bindPopup(html).bindTooltip(text).on('click', fn)
 *   map.flyTo([lat, lng], 16); map.fitBounds([[lat, lng], …], { padding: [40, 40] })
 *   const off = map.on('click', ({ latlng }) => …)
 *   map.destroy()  // when its element goes away
 *
 * This file draws and wires things together. The parts live next to it:
 *   basemap.ts   loading the data, lat/lng ↔ map units     camera.ts    the view and moving it
 *   gestures.ts  drag, pinch, wheel, keys                   labels.ts    street names
 *   overlays.ts  markers and lines                          streets.ts   offline intersection lookup
 */
import type { LatLng } from '../../types/geo'
import { onBasemapPart, project, unproject } from './basemap'
import { Camera, type FitOptions } from './camera'
import { Gestures } from './gestures'
import { displayName, placeLabels } from './labels'
import { Line, Marker, type Layer, type LineOptions, type MarkerOptions, type Overlay, type OverlayHost } from './overlays'
import { escapeHtml, svgEl } from './svg'
import type { BasemapPart } from './types'

/** Road classes, bottom to top (map.css styles each g-<class>). tg is the glow under at-risk lanes (t). */
const ROAD_ORDER = ['r', 'rail', 'l', 'c', 'm', 'a', 'x', 'bt', 'b', 'tg', 't']

/** Zoom bands for CSS (svg.z0 … svg.z4): line widths and which road classes show. */
const zoomBand = (mpp: number) => (mpp >= 40 ? 0 : mpp >= 15 ? 1 : mpp >= 6 ? 2 : mpp >= 2 ? 3 : 4)

export interface VectorMapOptions {
  center?: LatLng
  zoom?: number
  /** Show the ◎ "show my location" button. */
  locate?: boolean
  /** Accessible name for the map. */
  label?: string
}

export interface MapEvents {
  /** A tap on the map itself (not on a marker or line). */
  click: { latlng: LatLng }
  /** The view changed (every frame while it moves). */
  move: undefined
  zoom: undefined
  /** The visitor started moving the map themselves. */
  movestart: undefined
  locate: { latlng: LatLng }
  locateerror: undefined
}
type Handler<K extends keyof MapEvents> = (arg: MapEvents[K]) => void

export class VectorMap implements OverlayHost {
  readonly el: HTMLElement
  readonly camera: Camera
  /** True once the visitor has moved the map (or code moved it for them, see markMoved), so code stops
   * re-framing it automatically. */
  userMoved = false

  private readonly initialZoom: number
  private readonly svg: SVGSVGElement
  private readonly world: SVGGElement
  private readonly gWater: SVGGElement
  private readonly roadG: Record<string, SVGGElement>
  private readonly gLabels: SVGGElement
  private readonly gOverlay: SVGGElement
  private readonly popEl: HTMLDivElement
  private readonly tipEl: HTMLDivElement
  private readonly gestures: Gestures

  private readonly layers = new Map<string, Layer>()
  /** Point markers, rescaled on every zoom change. */
  private readonly points = new Set<Marker>()
  private readonly byEl = new WeakMap<Element, Overlay>()
  private readonly byId = new Map<string, Overlay>()
  private pop: Overlay | null = null
  private tipFor: Overlay | null = null

  private raf = 0
  private labelTimer: ReturnType<typeof setTimeout> | undefined
  private lastS = 0
  private zb = -1
  private gesture = false
  private lastTap: { t: number; x: number; y: number } | null = null
  private cleanups: (() => void)[] = []
  private readonly handlers: { [K in keyof MapEvents]: Set<Handler<K>> } = {
    click: new Set(), move: new Set(), zoom: new Set(), movestart: new Set(), locate: new Set(), locateerror: new Set(),
  }

  constructor(el: HTMLElement, opts: VectorMapOptions = {}) {
    this.el = el
    this.initialZoom = opts.zoom ?? 12
    this.camera = new Camera(() => this.schedule())
    if (opts.center) [this.camera.cx, this.camera.cy] = project(opts.center[0], opts.center[1])

    el.classList.add('vmap')
    el.tabIndex = 0
    el.setAttribute('role', 'application')
    el.setAttribute('aria-label', opts.label || 'Map')

    this.svg = svgEl('svg', {}, el)
    this.world = svgEl('g', {}, this.svg)
    this.gWater = svgEl('g', { class: 'vm-water' }, this.world)
    const gRoads = svgEl('g', { class: 'vm-roads' }, this.world)
    this.roadG = Object.fromEntries(ROAD_ORDER.map((c) => [c, svgEl('g', { class: `g-${c}` }, gRoads)]))
    this.gLabels = svgEl('g', { class: 'vm-labels' }, this.world)
    this.gOverlay = svgEl('g', { class: 'vm-overlay' }, this.world)

    this.popEl = hiddenDiv('vm-pop')
    this.tipEl = hiddenDiv('vm-tip')
    el.append(this.popEl, this.tipEl, this.controls(!!opts.locate), attribution())

    this.gestures = new Gestures(el, this.camera, {
      onTap: (e, target) => this.tap(e, target),
      onGestureStart: () => { this.gesture = true; this.svg.classList.add('moving'); this.hideTip() },
      onGestureEnd: () => { this.gesture = false; this.svg.classList.remove('moving'); this.schedule() },
      onUserMove: () => this.userMove(),
      onEscape: () => this.closePopup(),
    })

    // Tooltips on hover (mouse only; on touch a tap opens the popup instead).
    this.listen(el, 'pointerover', (e) => {
      const pe = e as PointerEvent
      if (pe.pointerType !== 'mouse' || this.gestures.dragging) return
      const o = this.overlayAt(pe.target)
      if (o) this.showTip(o)
    })
    this.listen(el, 'pointerout', (e) => {
      const pe = e as PointerEvent
      const o = this.overlayAt(pe.target)
      if (o && !o.el.contains(pe.relatedTarget as Node | null)) this.hideTip(o)
    })
    this.listen(this.popEl, 'click', (e) => { if ((e.target as Element).closest('.vm-pop-x')) this.closePopup() })

    const resizer = new ResizeObserver(() => this.resize())
    resizer.observe(el)
    this.cleanups.push(
      () => resizer.disconnect(),
      () => this.gestures.destroy(),
      onBasemapPart((part) => this.addPart(part)),
    )
    this.resize()
  }

  /** Removes everything this map added to its element and stops all its timers and listeners. */
  destroy(): void {
    cancelAnimationFrame(this.raf)
    clearTimeout(this.labelTimer)
    this.camera.stop()
    this.cleanups.forEach((fn) => fn())
    this.cleanups = []
    Object.values(this.handlers).forEach((set) => set.clear())
    this.el.replaceChildren()
    this.el.classList.remove('vmap')
    for (const a of ['tabindex', 'role', 'aria-label']) this.el.removeAttribute(a)
  }

  // ── view
  getCenter(): LatLng { return unproject(this.camera.cx, this.camera.cy) }
  getZoom(): number { return this.camera.zoom }
  setView(latlng: LatLng, zoom?: number): this { this.camera.setView(latlng, zoom); return this }
  flyTo(latlng: LatLng, zoom?: number): this { this.camera.flyTo(latlng, zoom); return this }
  fitBounds(latlngs: LatLng[], o?: FitOptions): this { this.camera.fitBounds(latlngs, o); return this }
  /** Re-measures the element, e.g. after it was hidden. (A ResizeObserver also does this.) */
  invalidateSize(): this { this.resize(); return this }
  /** The view now shows something the visitor asked for (a report, a camera): stop re-framing it automatically. */
  markMoved(): this { this.userMoved = true; return this }

  // ── layers, markers and lines
  /** Gets or creates a layer. Layers draw in the order they were first created. */
  layer(name: string): Layer {
    let l = this.layers.get(name)
    if (!l) {
      l = { g: svgEl('g', { class: `vm-layer-${name}` }, this.gOverlay), overlays: new Set(), visible: true }
      this.layers.set(name, l)
    }
    return l
  }

  marker(layerName: string, latlng: LatLng, o?: MarkerOptions): Marker {
    const layer = this.layer(layerName)
    const m = new Marker(this, layer, latlng, o)
    layer.overlays.add(m)
    this.points.add(m)
    return m
  }

  polyline(layerName: string, latlngs: LatLng[], o?: LineOptions): Line {
    const layer = this.layer(layerName)
    const line = new Line(this, layer, latlngs, o)
    layer.overlays.add(line)
    return line
  }

  /** The marker or line created with this `id` option, if it's on the map. */
  overlayById(id: string): Overlay | undefined {
    return this.byId.get(id)
  }

  clearLayer(name: string): void {
    const l = this.layers.get(name)
    if (l) [...l.overlays].forEach((o) => o.remove())
  }

  setLayerVisible(name: string, on: boolean): void {
    const l = this.layer(name)
    l.visible = on
    l.g.style.display = on ? '' : 'none'
    if (!on) this.closePopup()
  }

  // ── popup and tooltip: HTML boxes positioned over the SVG
  openPopup(o: Overlay): void {
    const html = typeof o.popup === 'function' ? o.popup() : o.popup
    if (html == null) return
    this.pop = o
    this.popEl.innerHTML = `<div class="vm-pop-box"><button type="button" class="vm-pop-x" aria-label="Close">×</button>${html}</div>`
    this.popEl.hidden = false
    this.hideTip()
    this.positionOverlays()
  }

  closePopup(o?: Overlay): void {
    if (o && this.pop !== o) return
    this.pop = null
    this.popEl.hidden = true
    this.popEl.replaceChildren()
  }

  showTip(o: Overlay): void {
    if (!o.tip || this.pop === o) return
    this.tipFor = o
    const box = document.createElement('div')
    box.className = 'vm-tip-box'
    box.textContent = o.tip
    this.tipEl.replaceChildren(box)
    this.tipEl.hidden = false
    this.positionOverlays()
  }

  hideTip(o?: Overlay): void {
    if (o && this.tipFor !== o) return
    this.tipFor = null
    this.tipEl.hidden = true
  }

  // ── events
  /** Listens for a map event. Returns a function that stops listening. */
  on<K extends keyof MapEvents>(event: K, fn: Handler<K>): () => void {
    const set = this.handlers[event]
    set.add(fn)
    return () => { set.delete(fn) }
  }

  private emit<K extends keyof MapEvents>(event: K, arg: MapEvents[K]): void {
    this.handlers[event].forEach((fn) => fn(arg))
  }

  /** Asks the browser for the visitor's location, then shows it and flies there. It never leaves the device. */
  locate(): void {
    if (!navigator.geolocation) return
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const ll: LatLng = [p.coords.latitude, p.coords.longitude]
        this.clearLayer('me')
        this.marker('me', ll, { shape: 'me', title: 'You are here' })
        this.userMove()
        this.flyTo(ll, 16)
        this.emit('locate', { latlng: ll })
      },
      () => this.emit('locateerror', undefined),
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }

  // ── OverlayHost (called by markers and lines)
  get scale(): number { return this.camera.s }
  register(o: Overlay): void {
    this.byEl.set(o.el, o)
    if (o.id) this.byId.set(o.id, o)
  }
  overlayMoved(o: Overlay): void { if (o === this.pop || o === this.tipFor) this.positionOverlays() }
  overlayRemoved(o: Overlay): void {
    this.closePopup(o)
    this.hideTip(o)
    o.el.remove()
    o.layer.overlays.delete(o)
    if (o instanceof Marker) this.points.delete(o)
    if (o.id && this.byId.get(o.id) === o) this.byId.delete(o.id)
  }

  // ── drawing
  private addPart(part: BasemapPart): void {
    if (part.water) {
      part.water.lake.forEach((d) => svgEl('path', { class: 'lake', d }, this.gWater))
      part.water.shore.forEach((d) => svgEl('path', { class: 'shore', d }, this.gWater))
      part.water.islands.forEach((d) => svgEl('path', { class: 'island', d }, this.gWater))
    }
    const frags: Record<string, DocumentFragment> = {}
    for (const [cls, d] of part.chunks) {
      if (!this.roadG[cls]) continue
      ;(frags[cls] ||= document.createDocumentFragment()).appendChild(svgEl('path', { d }))
    }
    for (const cls in frags) this.roadG[cls].appendChild(frags[cls])
    this.scheduleLabels(0)
  }

  private resize(): void {
    const W = this.el.clientWidth, H = this.el.clientHeight
    if (!W || !H) return // hidden
    this.camera.resize(W, H, this.initialZoom)
    this.lastS = 0
    this.render()
  }

  private schedule(): void {
    if (!this.raf) this.raf = requestAnimationFrame(() => this.render())
  }

  private render(): void {
    this.raf = 0
    const { W, H, s, cx, cy } = this.camera
    if (!W) return
    this.world.setAttribute('transform', `matrix(${s} 0 0 ${s} ${W / 2 - cx * s} ${H / 2 - cy * s})`)
    if (s !== this.lastS) {
      this.lastS = s
      for (const m of this.points) m.rescale(s)
      this.gLabels.setAttribute('font-size', String(11.5 / s))
      this.gLabels.setAttribute('stroke-width', String(3 / s))
      const zb = zoomBand(this.camera.mpp)
      if (zb !== this.zb) {
        this.svg.classList.remove(`z${this.zb}`)
        this.svg.classList.add(`z${zb}`)
        this.zb = zb
      }
      this.emit('zoom', undefined)
    }
    this.positionOverlays()
    this.scheduleLabels(this.gesture ? 220 : 80) // labels wait until the map settles
    this.emit('move', undefined)
  }

  private scheduleLabels(ms: number): void {
    clearTimeout(this.labelTimer)
    this.labelTimer = setTimeout(() => this.layoutLabels(), ms)
  }

  private layoutLabels(): void {
    const { W, H, s, cx, cy, mpp } = this.camera
    if (!W) return
    this.gLabels.innerHTML = placeLabels({ W, H, s, cx, cy, mpp })
      .map((c) => `<text transform="translate(${c.x.toFixed(1)} ${c.y.toFixed(1)}) rotate(${c.ang.toFixed(0)})">${escapeHtml(displayName(c.name))}</text>`)
      .join('')
  }

  private positionOverlays(): void {
    for (const [el, o] of [[this.popEl, this.pop], [this.tipEl, this.tipFor]] as const) {
      if (!o) continue
      const [sx, sy] = this.camera.worldToScreen(o.x, o.y)
      el.style.transform = `translate(${sx}px, ${sy - o.anchorOffset}px)`
    }
  }

  // ── input
  private userMove(): void {
    this.userMoved = true
    this.emit('movestart', undefined)
  }

  private zoomBy(factor: number): void {
    this.userMove()
    this.camera.zoomAround(this.camera.W / 2, this.camera.H / 2, factor, true)
  }

  private overlayAt(target: EventTarget | null): Overlay | undefined {
    const g = (target as Element | null)?.closest?.('.vm-mk')
    return g ? this.byEl.get(g) : undefined
  }

  /** The nearest visible line within `tolerance` pixels. Lines are hit-tested geometrically because
   * WebKit mis-hit-tests strokes drawn with vector-effect: non-scaling-stroke. */
  private lineAt(px: number, py: number, tolerance = 16): Line | null {
    const [wx, wy] = this.camera.screenToWorld(px, py)
    let best: Line | null = null
    let bestD = tolerance / this.camera.s
    for (const layer of this.layers.values()) {
      if (!layer.visible) continue
      for (const o of layer.overlays) {
        if (!(o instanceof Line)) continue
        const d = o.distanceTo(wx, wy)
        if (d < bestD) { bestD = d; best = o }
      }
    }
    return best
  }

  private tap(e: PointerEvent, target: Element | null): void {
    const r = this.el.getBoundingClientRect()
    const px = e.clientX - r.left, py = e.clientY - r.top

    let o = this.overlayAt(target)
    if (!o || o instanceof Line) o = this.lineAt(px, py) ?? o // point markers win over lines
    if (o) {
      o.click()
      if (o.popup) this.openPopup(o)
      return
    }

    // A second tap close by, soon after: zoom in there.
    const now = performance.now()
    const lt = this.lastTap
    if (lt && now - lt.t < 320 && Math.hypot(px - lt.x, py - lt.y) < 30) {
      this.lastTap = null
      this.userMove()
      this.camera.zoomAround(px, py, 2, true)
      return
    }
    this.lastTap = { t: now, x: px, y: py }
    this.closePopup()
    const [wx, wy] = this.camera.screenToWorld(px, py)
    this.emit('click', { latlng: unproject(wx, wy) })
  }

  private controls(locate: boolean): HTMLDivElement {
    const box = document.createElement('div')
    box.className = 'vm-ctrl'
    const button = (text: string, label: string, onClick: () => void, title?: string) => {
      const b = document.createElement('button')
      b.type = 'button'
      b.textContent = text
      b.setAttribute('aria-label', label)
      if (title) b.title = title
      b.addEventListener('click', onClick)
      box.append(b)
    }
    button('+', 'Zoom in', () => this.zoomBy(2))
    button('−', 'Zoom out', () => this.zoomBy(0.5))
    if (locate) button('◎', 'Show my location', () => this.locate(), 'Show my location (stays on your device)')
    return box
  }

  private listen(target: EventTarget, type: string, fn: (e: Event) => void): void {
    target.addEventListener(type, fn)
    this.cleanups.push(() => target.removeEventListener(type, fn))
  }
}

function hiddenDiv(className: string): HTMLDivElement {
  const d = document.createElement('div')
  d.className = className
  d.hidden = true
  return d
}

function attribution(): HTMLAnchorElement {
  const a = document.createElement('a')
  a.className = 'vm-attr'
  a.href = 'https://open.toronto.ca/open-data-license/'
  a.target = '_blank'
  a.rel = 'noopener'
  a.textContent = 'Map data © City of Toronto'
  return a
}
