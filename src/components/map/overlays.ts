/* Markers and lines drawn on a VectorMap. Create them with map.marker() and map.polyline(). */
import type { LatLng } from '../../shared/types.ts';
import { MAP_COLORS } from '../../styles/theme.ts';
import { project, unproject } from './basemap.ts';
import type { Pt } from './geometry.ts';
import { mk } from './svg.ts';
import type { VectorMap } from './vector-map.ts';

/** Popup content is HTML, built with esc() around everything from outside (see src/map/popups.ts). */
export type PopupContent = string | (() => string);

export interface MarkerOptions {
  r?: number;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  fillOpacity?: number;
  dash?: string | null;
  shape?: 'pin' | 'me';
  title?: string;
  className?: string;
}

/** A named group of markers and lines, drawn in its own <g>. */
export interface Layer {
  g: SVGGElement;
  markers: Set<Overlay>;
}

type Handler = () => void;

/** What markers and lines have in common: a popup, a tooltip and click handlers. */
export abstract class Overlay {
  readonly map: VectorMap;
  readonly layer: Layer;
  readonly o: MarkerOptions;
  el: SVGGElement;
  popup: PopupContent | null = null;
  tip: string | null = null;
  handlers: Record<string, Handler[]> = {};
  x = 0;
  y = 0;
  latlng: LatLng = [0, 0];
  constructor(map: VectorMap, layer: Layer, o: MarkerOptions, className: string) {
    this.map = map;
    this.layer = layer;
    this.o = o;
    this.el = mk('g', { class: `${className}${o.className ? ` ${o.className}` : ''}` }, layer.g);
    map.byEl.set(this.el, this);
  }
  getLatLng() {
    return this.latlng;
  }
  bindPopup(c: PopupContent) {
    this.popup = c;
    return this;
  }
  bindTooltip(t: string) {
    this.tip = t;
    return this;
  }
  openPopup() {
    this.map.openPopup(this);
    return this;
  }
  closePopup() {
    if (this.map.pop === this) this.map.closePopup();
    return this;
  }
  openTooltip() {
    this.map.showTip(this);
    return this;
  }
  closeTooltip() {
    if (this.map.tipM === this) this.map.hideTip();
    return this;
  }
  on(ev: 'click', fn: Handler) {
    (this.handlers[ev] ||= []).push(fn);
    return this;
  }
  fire(ev: string) {
    (this.handlers[ev] || []).forEach((fn) => fn());
  }
  remove() {
    this.closePopup();
    this.closeTooltip();
    this.el.remove();
    this.layer.markers.delete(this);
  }
}

export class Marker extends Overlay {
  constructor(map: VectorMap, layer: Layer, latlng: LatLng, o: MarkerOptions) {
    super(map, layer, o, 'vm-mk');
    if (o.shape === 'pin') {
      mk(
        'path',
        {
          d: 'M0 0C-2-6-11-12-11-21a11 11 0 1 1 22 0c0 9-9 15-11 21z',
          style: `fill:${o.fill || MAP_COLORS.marker};stroke:${MAP_COLORS.outline};stroke-width:2`,
        },
        this.el,
      );
      mk('circle', { cy: -21, r: 4, fill: MAP_COLORS.outline }, this.el);
    } else if (o.shape === 'me') {
      mk('circle', { r: 18, style: `fill:${MAP_COLORS.me};opacity:.18` }, this.el);
      mk(
        'circle',
        { r: 7, style: `fill:${MAP_COLORS.me};stroke:${MAP_COLORS.outline};stroke-width:3` },
        this.el,
      );
    } else {
      const r = o.r || 8;
      mk('circle', { r: Math.max(r + 6, 14), fill: 'transparent' }, this.el); // generous tap target
      const fill = o.fill || MAP_COLORS.marker;
      mk('circle', {
        r,
        style: `fill:${fill};fill-opacity:${o.fillOpacity ?? 0.85};stroke:${o.stroke || fill};stroke-width:${o.strokeWidth ?? 2}${o.dash ? `;stroke-dasharray:${o.dash}` : ''}`,
      }, this.el); // prettier-ignore
    }
    if (o.title) mk('title', {}, this.el).textContent = o.title;
    map.points.add(this);
    this.setLatLng(latlng);
  }
  setLatLng(ll: LatLng) {
    this.latlng = ll;
    [this.x, this.y] = project(ll[0], ll[1]);
    this.el.setAttribute('transform', `translate(${this.x} ${this.y}) scale(${1 / this.map.s})`);
    if (this.map.pop === this || this.map.tipM === this) this.map.positionOverlays();
    return this;
  }
  override remove() {
    super.remove();
    this.map.points.delete(this);
  }
}

export class Line extends Overlay {
  pts: Pt[];
  constructor(map: VectorMap, layer: Layer, latlngs: LatLng[], o: MarkerOptions) {
    super(map, layer, o, 'vm-mk vm-line');
    const pts = latlngs.map((ll) => project(ll[0], ll[1]));
    this.pts = pts;
    const d = `M${pts.map((q) => `${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join('L')}`;
    mk('path', { class: 'hit', d }, this.el);
    mk('path', { class: 'casing', d }, this.el);
    mk('path', { class: 'main', d }, this.el);
    if (o.title) mk('title', {}, this.el).textContent = o.title;
    // Popups anchor at the halfway point along the line
    const seg: number[] = [];
    let total = 0;
    for (let i = 1; i < pts.length; i++) {
      const L = Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]);
      seg.push(L);
      total += L;
    }
    let acc = 0;
    [this.x, this.y] = pts[0]!;
    for (let i = 0; i < seg.length; i++) {
      if (acc + seg[i]! >= total / 2) {
        const t = seg[i] ? (total / 2 - acc) / seg[i]! : 0;
        this.x = pts[i]![0] + t * (pts[i + 1]![0] - pts[i]![0]);
        this.y = pts[i]![1] + t * (pts[i + 1]![1] - pts[i]![1]);
        break;
      }
      acc += seg[i]!;
    }
    this.latlng = unproject(this.x, this.y);
  }
}
