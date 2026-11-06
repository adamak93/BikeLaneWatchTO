/* VectorMap: a small SVG map for the self-hosted Toronto basemap (public/basemap/core.json + streets.json).
 * No tiles and no third-party map servers: the whole city is ~250 KB, downloaded once and cached.
 * Framework-free on purpose: React components drive it through src/map/controller.ts.
 *
 *   const map = new VectorMap(el, { center: [lat, lng], zoom: 13, locate: true });
 *   map.marker('layer', [lat, lng], { r: 10, fill: '#e8501a' }).bindPopup(html).bindTooltip(text).on('click', fn);
 *   map.flyTo([lat, lng], 16); map.fitBounds([[lat, lng], …], { padding: [40, 40] }); map.on('click', ({ latlng }) => …);
 *
 * Zoom numbers match web-map conventions (16 ≈ street level) so callers can think in familiar units.
 * The pieces around it:
 *   basemap.ts        loading the data, the [lat, lng] ↔ map-unit projection, street-label candidates
 *   intersections.ts  offline intersection geocoding (findIntersection, streetBetween); no DOM
 *   overlays.ts       Marker and Line
 *   geometry.ts, svg.ts  small helpers
 */
import type { LatLng } from '../../shared/types.ts';
import { labelCandidates, project, store, unproject, type Part } from './basemap.ts';
import { closestOnSeg, type Box, type Pt } from './geometry.ts';
import { Line, Marker, type Layer, type MarkerOptions, type Overlay } from './overlays.ts';
import { esc, mk, reducedMotion } from './svg.ts';

const MPP_Z0 = 156543.03392 * Math.cos((43.7 * Math.PI) / 180); // metres/pixel at zoom 0, Toronto latitude
const ORDER = ['r', 'rail', 'l', 'c', 'm', 'a', 'x', 'bt', 'b', 'tg', 't'];
// City abbreviations that read oddly on a map label
const displayName = (n: string) =>
  n
    .replace(/^F G Gardiner Xy/, 'Gardiner Expy')
    .replace(/^Don Valley Pkwy/, 'DVP')
    .replace(/\bXy\b/, 'Expy');

export interface MapOptions {
  center?: LatLng;
  zoom?: number;
  /** Show the ◎ "show my location" button. */
  locate?: boolean;
  /** For screen readers. */
  label?: string;
}

type MapEvent = 'click' | 'movestart' | 'locate' | 'locateerror';
type MapHandler = (arg: { latlng: LatLng }) => void;

interface Pointer {
  x: number;
  y: number;
}
interface Drag {
  x: number;
  y: number;
  cx: number;
  cy: number;
  moved: boolean;
  target?: EventTarget | null;
  samples: [number, number, number][];
}

// ───────── The map ─────────
export class VectorMap {
  readonly el: HTMLElement;
  readonly byEl = new WeakMap<Element, Overlay>();
  readonly points = new Set<Marker>(); // point markers: rescaled on zoom so they keep their size on screen
  private readonly layers = new Map<string, Layer>();
  private readonly handlers: Partial<Record<MapEvent, MapHandler[]>> = {};
  private readonly pointers = new Map<number, Pointer>();
  private readonly svg: SVGSVGElement;
  private readonly world: SVGGElement;
  private readonly gWater: SVGGElement;
  private readonly roadG: Record<string, SVGGElement>;
  private readonly gLabels: SVGGElement;
  private readonly gOverlay: SVGGElement;
  private readonly popEl: HTMLElement;
  private readonly tipEl: HTMLElement;
  private readonly initialZoom: number;
  private readonly resizeObserver: ResizeObserver;
  private readonly onPart = (part: Part) => this.addPart(part);
  private W = 0;
  private H = 0;
  /** Scale: screen pixels per map unit */
  s = 0.05;
  private cx = 0;
  private cy = 0;
  private zb = -1;
  private lastS = 0;
  private raf = 0;
  private anim = 0;
  private labelTimer: ReturnType<typeof setTimeout> | undefined;
  private gesture = false;
  private drag: Drag | null = null;
  private pinch: { d: number; s: number; world: Pt } | null = null;
  private lastTap: { t: number; x: number; y: number } | null = null;
  pop: Overlay | null = null;
  tipM: Overlay | null = null;
  /** True once the visitor has panned or zoomed, so the page stops re-framing the map for them. */
  userMoved = false;

  constructor(el: HTMLElement, opts: MapOptions = {}) {
    this.el = el;
    el.classList.add('vmap');
    el.tabIndex = 0;
    el.setAttribute('role', 'application');
    el.setAttribute('aria-label', opts.label || 'Map');

    this.svg = mk('svg', {}, el);
    this.world = mk('g', {}, this.svg);
    this.gWater = mk('g', { class: 'vm-water' }, this.world);
    const gRoads = mk('g', { class: 'vm-roads' }, this.world);
    this.roadG = Object.fromEntries(ORDER.map((c) => [c, mk('g', { class: `g-${c}` }, gRoads)]));
    this.gLabels = mk('g', { class: 'vm-labels' }, this.world);
    this.gOverlay = mk('g', { class: 'vm-overlay' }, this.world);

    el.insertAdjacentHTML(
      'beforeend',
      `<div class="vm-pop" hidden></div><div class="vm-tip" hidden></div>
      <div class="vm-ctrl"><button type="button" data-vz="1" aria-label="Zoom in">+</button><button type="button" data-vz="-1" aria-label="Zoom out">−</button>${opts.locate ? '<button type="button" data-vlocate aria-label="Show my location" title="Show my location (stays on your device)">◎</button>' : ''}</div>
      <a class="vm-attr" href="https://open.toronto.ca/open-data-license/" target="_blank" rel="noopener">Map data © City of Toronto</a>`,
    );
    this.popEl = el.querySelector('.vm-pop')!;
    this.tipEl = el.querySelector('.vm-tip')!;

    if (opts.center) [this.cx, this.cy] = project(opts.center[0], opts.center[1]);
    this.initialZoom = opts.zoom ?? 12;

    store.parts.forEach(this.onPart);
    store.subs.add(this.onPart);

    this.bind();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(el);
    this.resize();
  }

  /** Stops listening for basemap data and size changes. Call when the element goes away. */
  destroy() {
    store.subs.delete(this.onPart);
    this.resizeObserver.disconnect();
    this.stopAnim();
    clearTimeout(this.labelTimer);
    if (this.raf) cancelAnimationFrame(this.raf);
    this.el.replaceChildren();
  }

  // ── data → DOM
  private addPart(part: Part) {
    if (part.water) {
      part.water.lake.forEach((d) => mk('path', { class: 'lake', d }, this.gWater));
      part.water.shore.forEach((d) => mk('path', { class: 'shore', d }, this.gWater));
      part.water.islands.forEach((d) => mk('path', { class: 'island', d }, this.gWater));
    }
    const frag: Record<string, DocumentFragment> = {};
    for (const [cls, d] of part.chunks) {
      if (!this.roadG[cls]) continue;
      (frag[cls] ||= document.createDocumentFragment()).appendChild(mk('path', { d }));
    }
    for (const cls in frag) this.roadG[cls]!.appendChild(frag[cls]!);
    this.scheduleLabels(0);
  }

  // ── geometry helpers
  private sFromZoom(z: number) {
    return (store.proj.q * 2 ** z) / MPP_Z0;
  }
  private zoomFromS(s: number) {
    return Math.log2((MPP_Z0 * s) / store.proj.q);
  }
  private fitS() {
    const [x0, y0, x1, y1] = store.bbox;
    return Math.min(this.W / (x1 - x0), this.H / (y1 - y0));
  }
  private clampS(s: number) {
    return Math.min(this.sFromZoom(19), Math.max(this.fitS() * 0.8, s));
  }
  private clampCenter() {
    const [x0, y0, x1, y1] = store.bbox;
    this.cx = Math.min(x1, Math.max(x0, this.cx));
    this.cy = Math.min(y1, Math.max(y0, this.cy));
  }
  private screenToWorld(clientX: number, clientY: number): Pt {
    const r = this.el.getBoundingClientRect();
    return [
      this.cx + (clientX - r.left - this.W / 2) / this.s,
      this.cy + (clientY - r.top - this.H / 2) / this.s,
    ];
  }
  private worldToScreen(x: number, y: number): Pt {
    return [(x - this.cx) * this.s + this.W / 2, (y - this.cy) * this.s + this.H / 2];
  }

  private resize() {
    const W = this.el.clientWidth;
    const H = this.el.clientHeight;
    if (!W || !H) return;
    const first = !this.W;
    this.W = W;
    this.H = H;
    if (first) this.s = this.clampS(this.sFromZoom(this.initialZoom));
    this.s = this.clampS(this.s);
    this.lastS = 0;
    this.render();
  }

  // ── rendering
  private schedule() {
    if (!this.raf) this.raf = requestAnimationFrame(() => this.render());
  }
  private render() {
    this.raf = 0;
    if (!this.W) return;
    const { s } = this;
    this.world.setAttribute(
      'transform',
      `matrix(${s} 0 0 ${s} ${this.W / 2 - this.cx * s} ${this.H / 2 - this.cy * s})`,
    );
    if (s !== this.lastS) {
      this.lastS = s;
      const inv = 1 / s;
      for (const m of this.points)
        m.el.setAttribute('transform', `translate(${m.x} ${m.y}) scale(${inv})`);
      this.gLabels.setAttribute('font-size', String(11.5 * inv));
      this.gLabels.setAttribute('stroke-width', String(3 * inv));
      const mpp = store.proj.q / s;
      const zb = mpp >= 40 ? 0 : mpp >= 15 ? 1 : mpp >= 6 ? 2 : mpp >= 2 ? 3 : 4; // zoom band for the CSS line widths
      if (zb !== this.zb) {
        this.svg.classList.remove(`z${this.zb}`);
        this.svg.classList.add(`z${zb}`);
        this.zb = zb;
      }
    }
    this.positionOverlays();
    this.scheduleLabels(this.gesture ? 220 : 80);
  }
  private scheduleLabels(ms: number) {
    clearTimeout(this.labelTimer);
    this.labelTimer = setTimeout(() => this.layoutLabels(), ms);
  }
  /** Places street names, skipping any that would overlap one already placed. */
  private layoutLabels() {
    if (!this.W) return;
    const { s } = this;
    const mpp = store.proj.q / s;
    const pad = 60 / s;
    const x0 = this.cx - this.W / 2 / s - pad;
    const x1 = this.cx + this.W / 2 / s + pad;
    const y0 = this.cy - this.H / 2 / s - pad;
    const y1 = this.cy + this.H / 2 / s + pad;
    const G = 64;
    const grid = new Map<string, Box[]>();
    const byName = new Map<string, Pt[]>();
    let html = '';
    let n = 0;
    for (const c of labelCandidates()) {
      if (mpp > c.mpp || c.x < x0 || c.x > x1 || c.y < y0 || c.y > y1) continue;
      const [sx, sy] = this.worldToScreen(c.x, c.y);
      const prev = byName.get(c.name);
      if (prev && prev.some(([px, py]) => Math.hypot(px - sx, py - sy) < 280)) continue;
      const w = c.name.length * 6.6 + 8;
      const h = 14;
      const r = (c.ang * Math.PI) / 180;
      const bw = Math.abs(w * Math.cos(r)) + Math.abs(h * Math.sin(r));
      const bh = Math.abs(w * Math.sin(r)) + Math.abs(h * Math.cos(r));
      const box: Box = [sx - bw / 2, sy - bh / 2, sx + bw / 2, sy + bh / 2];
      const cells: string[] = [];
      let hit = false;
      for (let gx = Math.floor(box[0] / G); gx <= Math.floor(box[2] / G) && !hit; gx++) {
        for (let gy = Math.floor(box[1] / G); gy <= Math.floor(box[3] / G) && !hit; gy++) {
          const k = `${gx},${gy}`;
          cells.push(k);
          for (const b of grid.get(k) || []) {
            if (b[0] < box[2] && b[2] > box[0] && b[1] < box[3] && b[3] > box[1]) {
              hit = true;
              break;
            }
          }
        }
      }
      if (hit) continue;
      cells.forEach((k) => {
        const a = grid.get(k);
        if (a) a.push(box);
        else grid.set(k, [box]);
      });
      if (prev) prev.push([sx, sy]);
      else byName.set(c.name, [[sx, sy]]);
      html += `<text transform="translate(${c.x.toFixed(1)} ${c.y.toFixed(1)}) rotate(${c.ang.toFixed(0)})">${esc(displayName(c.name))}</text>`;
      if (++n >= 160) break;
    }
    this.gLabels.innerHTML = html;
  }

  // ── view changes
  setView(latlng: LatLng, zoom?: number) {
    [this.cx, this.cy] = project(latlng[0], latlng[1]);
    if (zoom != null) this.s = this.clampS(this.sFromZoom(zoom));
    this.clampCenter();
    this.schedule();
    return this;
  }
  getCenter() {
    return unproject(this.cx, this.cy);
  }
  getZoom() {
    return this.zoomFromS(this.s);
  }
  /** Call after the element changes size while hidden (e.g. a tab or dialog opens). */
  invalidateSize() {
    this.resize();
  }
  private animateTo(cx: number, cy: number, s: number, ms = 450) {
    this.stopAnim();
    s = this.clampS(s);
    if (reducedMotion() || !this.W) {
      Object.assign(this, { cx, cy, s });
      this.clampCenter();
      this.schedule();
      return;
    }
    const from = { cx: this.cx, cy: this.cy, ls: Math.log(this.s) };
    const t0 = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / ms);
      const e = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
      this.cx = from.cx + (cx - from.cx) * e;
      this.cy = from.cy + (cy - from.cy) * e;
      this.s = Math.exp(from.ls + (Math.log(s) - from.ls) * e);
      this.render();
      this.anim = t < 1 ? requestAnimationFrame(step) : 0;
    };
    this.anim = requestAnimationFrame(step);
  }
  private stopAnim() {
    if (this.anim) cancelAnimationFrame(this.anim);
    this.anim = 0;
  }
  flyTo(latlng: LatLng, zoom?: number) {
    const [x, y] = project(latlng[0], latlng[1]);
    this.animateTo(x, y, zoom != null ? this.sFromZoom(zoom) : this.s);
    return this;
  }
  fitBounds(
    latlngs: LatLng[],
    o: { padding?: Pt; paddingTopLeft?: Pt; paddingBottomRight?: Pt; maxZoom?: number } = {},
  ) {
    if (!latlngs.length || !this.W) return this;
    const pts = latlngs.map((ll) => project(ll[0], ll[1]));
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const tl = o.paddingTopLeft || o.padding || [40, 40];
    const br = o.paddingBottomRight || o.padding || [40, 40];
    const aw = Math.max(40, this.W - tl[0] - br[0]);
    const ah = Math.max(40, this.H - tl[1] - br[1]);
    let s = Math.min(aw / Math.max(x1 - x0, 1e-6), ah / Math.max(y1 - y0, 1e-6));
    s = Math.min(s, this.sFromZoom(o.maxZoom ?? 16));
    s = this.clampS(s);
    this.cx = (x0 + x1) / 2 + (br[0] - tl[0]) / 2 / s;
    this.cy = (y0 + y1) / 2 + (br[1] - tl[1]) / 2 / s;
    this.s = s;
    this.clampCenter();
    this.schedule();
    return this;
  }
  private zoomAround(clientX: number, clientY: number, factor: number, animate: boolean) {
    const [wx, wy] = this.screenToWorld(clientX, clientY);
    const r = this.el.getBoundingClientRect();
    const ns = this.clampS(this.s * factor);
    const ncx = wx - (clientX - r.left - this.W / 2) / ns;
    const ncy = wy - (clientY - r.top - this.H / 2) / ns;
    if (animate) this.animateTo(ncx, ncy, ns, 250);
    else {
      this.cx = ncx;
      this.cy = ncy;
      this.s = ns;
      this.clampCenter();
      this.schedule();
    }
  }

  // ── layers & markers
  /** A named group of markers and lines. Layers draw in the order they were first created. */
  layer(name: string): Layer {
    let l = this.layers.get(name);
    if (!l) {
      l = { g: mk('g', { class: `vm-layer-${name}` }, this.gOverlay), markers: new Set() };
      this.layers.set(name, l);
    }
    return l;
  }
  marker(layerName: string, latlng: LatLng, o: MarkerOptions = {}) {
    const layer = this.layer(layerName);
    const m = new Marker(this, layer, latlng, o);
    layer.markers.add(m);
    return m;
  }
  polyline(layerName: string, latlngs: LatLng[], o: MarkerOptions = {}) {
    const layer = this.layer(layerName);
    const line = new Line(this, layer, latlngs, o);
    layer.markers.add(line);
    return line;
  }
  clearLayer(name: string) {
    const l = this.layers.get(name);
    if (l) [...l.markers].forEach((m) => m.remove());
  }
  setLayerVisible(name: string, on: boolean) {
    this.layer(name).g.style.display = on ? '' : 'none';
    if (!on) this.closePopup();
  }

  // ── popup & tooltip (HTML overlays positioned over the SVG)
  openPopup(m: Overlay) {
    const html = typeof m.popup === 'function' ? m.popup() : m.popup;
    if (html == null) return;
    this.pop = m;
    this.popEl.innerHTML = `<div class="vm-pop-box"><button type="button" class="vm-pop-x" aria-label="Close">×</button>${html}</div>`;
    this.popEl.hidden = false;
    this.hideTip();
    this.positionOverlays();
  }
  closePopup() {
    this.pop = null;
    this.popEl.hidden = true;
    this.popEl.innerHTML = '';
  }
  showTip(m: Overlay) {
    if (!m.tip || this.pop === m) return;
    this.tipM = m;
    this.tipEl.innerHTML = `<div class="vm-tip-box">${esc(m.tip)}</div>`;
    this.tipEl.hidden = false;
    this.positionOverlays();
  }
  hideTip() {
    this.tipM = null;
    this.tipEl.hidden = true;
  }
  positionOverlays() {
    for (const [el, m] of [
      [this.popEl, this.pop],
      [this.tipEl, this.tipM],
    ] as const) {
      if (!m) continue;
      const [sx, sy] = this.worldToScreen(m.x, m.y);
      el.style.transform = `translate(${sx}px, ${sy - (m.o.shape === 'pin' ? 24 : m.o.r || 8)}px)`;
    }
  }

  // ── events
  on(ev: MapEvent, fn: MapHandler) {
    (this.handlers[ev] ||= []).push(fn);
    return this;
  }
  private emit(ev: MapEvent, arg: { latlng: LatLng } = { latlng: this.getCenter() }) {
    (this.handlers[ev] || []).forEach((fn) => fn(arg));
  }
  private userMove() {
    this.userMoved = true;
    this.emit('movestart');
  }

  private bind() {
    const el = this.el;
    el.addEventListener('pointerdown', (e) => this.down(e));
    el.addEventListener('pointermove', (e) => this.move(e));
    el.addEventListener('pointerup', (e) => this.up(e));
    el.addEventListener('pointercancel', (e) => {
      this.pointers.delete(e.pointerId);
      this.pinch = null;
      this.drag = null;
      this.endGesture();
    });
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      const dy = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1);
      this.stopAnim();
      this.userMove();
      this.zoomAround(e.clientX, e.clientY, Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.002)), false);
    }, { passive: false }); // prettier-ignore
    el.addEventListener('pointerover', (e) => {
      if (e.pointerType !== 'mouse' || this.drag) return;
      const m = this.overlayAt(e.target);
      if (m) this.showTip(m);
    });
    el.addEventListener('pointerout', (e) => {
      const m = this.overlayAt(e.target);
      if (m && !m.el.contains(e.relatedTarget as Node | null)) m.closeTooltip();
    });
    el.addEventListener('click', (e) => {
      const t = e.target as Element;
      const z = t.closest<HTMLElement>('[data-vz]');
      if (z) {
        const r = el.getBoundingClientRect();
        this.userMove();
        this.zoomAround(
          r.left + this.W / 2,
          r.top + this.H / 2,
          z.dataset.vz === '1' ? 2 : 0.5,
          true,
        );
        return;
      }
      if (t.closest('[data-vlocate]')) {
        this.locate();
        return;
      }
      if (t.closest('.vm-pop-x')) this.closePopup();
    });
    el.addEventListener('keydown', (e) => {
      const step = 80 / this.s;
      const k = (
        {
          ArrowLeft: [-step, 0],
          ArrowRight: [step, 0],
          ArrowUp: [0, -step],
          ArrowDown: [0, step],
        } as Record<string, Pt>
      )[e.key];
      if (k) {
        e.preventDefault();
        this.userMove();
        this.animateTo(this.cx + k[0], this.cy + k[1], this.s, 150);
        return;
      }
      if (e.key === '+' || e.key === '=') {
        this.userMove();
        this.animateTo(this.cx, this.cy, this.s * 2, 200);
      }
      if (e.key === '-' || e.key === '_') {
        this.userMove();
        this.animateTo(this.cx, this.cy, this.s / 2, 200);
      }
      if (e.key === 'Escape') this.closePopup();
    });
  }
  private overlayAt(target: EventTarget | null | undefined) {
    const g = (target as Element | null)?.closest?.('.vm-mk');
    return g ? this.byEl.get(g) : undefined;
  }
  /** The first two fingers down, for pinch zoom. Only call while two or more are down. */
  private twoPointers() {
    return [...this.pointers.values()] as [Pointer, Pointer];
  }
  private down(e: PointerEvent) {
    if ((e.target as Element).closest('.vm-pop, .vm-ctrl, .vm-attr')) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    try {
      this.el.setPointerCapture(e.pointerId);
    } catch {
      // pointer already gone; keep handling the gesture
    }
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.stopAnim();
    if (this.pointers.size === 1) {
      this.drag = {
        x: e.clientX,
        y: e.clientY,
        cx: this.cx,
        cy: this.cy,
        moved: false,
        target: e.target,
        samples: [[performance.now(), e.clientX, e.clientY]],
      };
    } else if (this.pointers.size === 2) {
      if (this.drag) this.drag.moved = true;
      const [a, b] = this.twoPointers();
      this.pinch = {
        d: Math.hypot(a.x - b.x, a.y - b.y) || 1,
        s: this.s,
        world: this.screenToWorld((a.x + b.x) / 2, (a.y + b.y) / 2),
      };
      this.startGesture();
    }
  }
  private move(e: PointerEvent) {
    if (!this.pointers.has(e.pointerId)) return;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pinch && this.pointers.size >= 2) {
      const [a, b] = this.twoPointers();
      const r = this.el.getBoundingClientRect();
      this.s = this.clampS((this.pinch.s * Math.hypot(a.x - b.x, a.y - b.y)) / this.pinch.d);
      this.cx = this.pinch.world[0] - ((a.x + b.x) / 2 - r.left - this.W / 2) / this.s;
      this.cy = this.pinch.world[1] - ((a.y + b.y) / 2 - r.top - this.H / 2) / this.s;
      this.clampCenter();
      this.schedule();
      return;
    }
    const g = this.drag;
    if (!g) return;
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    if (!g.moved && Math.hypot(dx, dy) < 6) return;
    if (!g.moved) {
      g.moved = true;
      this.startGesture();
    }
    this.cx = g.cx - dx / this.s;
    this.cy = g.cy - dy / this.s;
    this.clampCenter();
    g.samples.push([performance.now(), e.clientX, e.clientY]);
    if (g.samples.length > 6) g.samples.shift();
    this.schedule();
  }
  private up(e: PointerEvent) {
    if (!this.pointers.has(e.pointerId)) return;
    this.pointers.delete(e.pointerId);
    if (this.pinch) {
      if (this.pointers.size < 2) {
        this.pinch = null;
        const rest = [...this.pointers.values()][0];
        this.drag = rest
          ? { x: rest.x, y: rest.y, cx: this.cx, cy: this.cy, moved: true, samples: [] }
          : null;
        if (!rest) this.endGesture();
      }
      return;
    }
    const g = this.drag;
    this.drag = null;
    if (!g) return;
    if (!g.moved) {
      this.tap(e, g.target);
      return;
    }
    const sm = g.samples;
    if (!reducedMotion() && sm.length >= 2) {
      const [t0, x0, y0] = sm[0]!;
      const [t1, x1, y1] = sm[sm.length - 1]!;
      if (t1 > t0 && performance.now() - t1 < 80) {
        const vx = (x1 - x0) / (t1 - t0);
        const vy = (y1 - y0) / (t1 - t0);
        if (Math.hypot(vx, vy) > 0.3) {
          this.coast(vx, vy);
          return;
        }
      }
    }
    this.endGesture();
  }
  private startGesture() {
    this.gesture = true;
    this.svg.classList.add('moving');
    this.hideTip();
    this.userMove();
  }
  private endGesture() {
    this.gesture = false;
    this.svg.classList.remove('moving');
    this.schedule();
  }
  /** Keeps the map gliding after a flick, slowing down. */
  private coast(vx: number, vy: number) {
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(48, now - last);
      last = now;
      this.cx -= (vx * dt) / this.s;
      this.cy -= (vy * dt) / this.s;
      this.clampCenter();
      const f = 0.995 ** dt;
      vx *= f;
      vy *= f;
      this.render();
      if (Math.hypot(vx, vy) > 0.02) this.anim = requestAnimationFrame(step);
      else {
        this.anim = 0;
        this.endGesture();
      }
    };
    this.anim = requestAnimationFrame(step);
  }
  // Lines are hit-tested geometrically: WebKit mis-hit-tests strokes drawn with non-scaling-stroke.
  private lineAt(clientX: number, clientY: number, px = 16) {
    const [wx, wy] = this.screenToWorld(clientX, clientY);
    let best: Line | null = null;
    let bestD = px / this.s;
    for (const layer of this.layers.values()) {
      if (layer.g.style.display === 'none') continue;
      for (const m of layer.markers) {
        if (!(m instanceof Line)) continue;
        const p = m.pts;
        for (let i = 1; i < p.length; i++) {
          const [ax, ay] = p[i - 1]!;
          const [bx, by] = p[i]!;
          const [x, y] = closestOnSeg(wx, wy, ax, ay, bx, by);
          const d = Math.hypot(wx - x, wy - y);
          if (d < bestD) {
            bestD = d;
            best = m;
          }
        }
      }
    }
    return best;
  }
  private tap(e: PointerEvent, target: EventTarget | null | undefined) {
    let m = this.overlayAt(target);
    if (!m || m instanceof Line) m = this.lineAt(e.clientX, e.clientY) || m; // point markers win over lines
    if (m) {
      m.fire('click');
      if (m.popup) m.openPopup();
      return;
    }
    const now = performance.now();
    const lt = this.lastTap;
    if (lt && now - lt.t < 320 && Math.hypot(e.clientX - lt.x, e.clientY - lt.y) < 30) {
      // double tap: zoom in
      this.lastTap = null;
      this.userMove();
      this.zoomAround(e.clientX, e.clientY, 2, true);
      return;
    }
    this.lastTap = { t: now, x: e.clientX, y: e.clientY };
    this.closePopup();
    const [wx, wy] = this.screenToWorld(e.clientX, e.clientY);
    this.emit('click', { latlng: unproject(wx, wy) });
  }
  /** Shows the visitor's own position. It never leaves their device. */
  locate() {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const ll: LatLng = [p.coords.latitude, p.coords.longitude];
        this.clearLayer('me');
        this.marker('me', ll, { shape: 'me', title: 'You are here' });
        this.userMove();
        this.flyTo(ll, 16);
        this.emit('locate', { latlng: ll });
      },
      () => this.emit('locateerror'),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }
}
