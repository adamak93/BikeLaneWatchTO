/* The main map, as the React components see it. Wraps a VectorMap and knows how to draw each kind of
 * thing on it (reports, removal work, City work, events), which overlay belongs to which id, and how
 * to frame and focus. Components call it from effects (src/pages/map/MapView.tsx); nothing here
 * knows about React.
 */
import { CONFIG } from '../../config.ts';
import { hasStarted } from '../../utils/cityWork.ts';
import { statusOf, titleOf } from '../../utils/reports.ts';
import { WORKS_STATUS, type Work } from '../../utils/works.ts';
import type { SiteEvent } from '../content/events.ts';
import { fmtEventShort } from '../content/events.ts';
import { cssVar, isWide } from '../../styles/theme.ts';
import type { LatLng, Permit, Report } from '../../shared/types.ts';
import { cityWorkPopup, eventPopup, reportPopup, worksPopup } from './popups.ts';
import { loadBasemap } from './basemap.ts';
import type { Overlay } from './overlays.ts';
import { VectorMap } from './vector-map.ts';

// Bumped by vite.config.ts with a hash of public/basemap/, so visitors get new map data when it changes.
declare const __BASEMAP_VERSION__: string;
const BASEMAP_VERSION = typeof __BASEMAP_VERSION__ === 'string' ? __BASEMAP_VERSION__ : '';

/** Draw order, bottom to top. */
const LAYERS = ['city', 'works', 'items', 'event'] as const;

interface Drawn {
  overlay: Overlay;
  /** A stretch (works, City work): the whole of it is framed when focused */
  latlngs?: LatLng[];
  /** A point (report, event): the map flies to it when focused */
  coords?: LatLng;
}

export type OnSelect = (id: string) => void;

export class MapController {
  readonly map: VectorMap;
  private readonly drawn = new Map<string, Drawn>();

  constructor(el: HTMLElement, { live }: { live: boolean }) {
    loadBasemap('/basemap/', BASEMAP_VERSION);
    // The ◎ "show my location" button only helps with finding crews nearby, so it's there only with live reports.
    this.map = new VectorMap(el, {
      center: CONFIG.MAP_CENTER,
      zoom: CONFIG.MAP_ZOOM,
      locate: live,
      label: live ? 'Map of crew reports' : 'Map of the bike lanes at risk',
    });
    LAYERS.forEach((l) => this.map.layer(l));
  }

  destroy() {
    this.map.destroy();
  }

  /** Removes everything on one layer, before it's drawn again. */
  private clear(layer: (typeof LAYERS)[number]) {
    this.map.clearLayer(layer);
    const l = this.map.layer(layer);
    for (const [id, d] of this.drawn) if (d.overlay.layer === l) this.drawn.delete(id);
  }

  /** Crew reports with a place, as circles: solid when verified, dashed when not, faded when cleared. */
  drawReports(reports: Report[], onSelect: OnSelect) {
    this.clear('items');
    const crew = cssVar('crew');
    const grey = cssVar('pending');
    for (const r of reports) {
      if (!r.coords) continue;
      const st = statusOf(r);
      const color = st === 'pending' || st === 'cleared' ? grey : crew;
      const m = this.map
        .marker('items', r.coords, {
          r: st === 'pending' ? 9 : 12,
          fill: color,
          stroke: color,
          strokeWidth: 3,
          fillOpacity: st === 'pending' ? 0.15 : st === 'cleared' ? 0.35 : 0.85,
          dash: st === 'pending' ? '4 4' : null,
        })
        .bindPopup(() => reportPopup(r))
        .bindTooltip(titleOf(r))
        .on('click', () => onSelect(r.id));
      this.drawn.set(r.id, { overlay: m, coords: r.coords });
    }
  }

  /** Removal work, as hazard stripes. */
  drawWorks(works: Work[], onSelect: OnSelect) {
    this.clear('works');
    for (const w of works) {
      const line = this.map
        .polyline('works', w.latlngs, { className: WORKS_STATUS[w.status].lineClass })
        .bindTooltip(`${w.status === 'ended' ? '' : '🚧 '}${w.title}`)
        .bindPopup(() => worksPopup(w))
        .on('click', () => onSelect(w.id));
      this.drawn.set(w.id, { overlay: line, latlngs: w.latlngs });
    }
  }

  /** Other City work: dashed purple over the green lane, so the lane stays visible. */
  drawCityWork(list: Permit[], onSelect: OnSelect) {
    this.clear('city');
    for (const w of list) {
      const className = `vm-city${hasStarted(w) ? '' : ' vm-planned'}`;
      const overlay =
        w.latlngs.length > 1
          ? this.map.polyline('city', w.latlngs, { className })
          : this.map.marker('city', w.latlngs[0]!, {
              className,
              r: 6,
              fill: cssVar('city'),
              fillOpacity: 0.5,
            });
      overlay
        .bindTooltip(`City work: ${w.title}`)
        .bindPopup(() => cityWorkPopup(w))
        .on('click', () => onSelect(w.id));
      this.drawn.set(w.id, { overlay, latlngs: w.latlngs });
    }
  }

  /** Event pins, on top of everything else. */
  drawEvents(events: SiteEvent[], onSelect: OnSelect) {
    this.clear('event');
    const color = cssVar('event');
    for (const e of events) {
      if (!e.coords) continue;
      const m = this.map
        .marker('event', e.coords, { shape: 'pin', fill: color, title: e.title })
        .bindTooltip(`${e.title} · ${fmtEventShort(e)}`)
        .bindPopup(() => eventPopup(e))
        .on('click', () => onSelect(e.id));
      this.drawn.set(e.id, { overlay: m, coords: e.coords });
    }
  }

  /** Fits the view to these points, unless the visitor has moved the map themselves. */
  fitAll(points: LatLng[]) {
    if (!points.length || this.map.userMoved) return;
    const wide = isWide(); // phones: keep markers clear of the chips and the peeking sheet
    this.map.fitBounds(points, {
      paddingTopLeft: wide ? [60, 60] : [40, 70],
      paddingBottomRight: wide ? [60, 60] : [40, 100],
      maxZoom: 15,
    });
  }

  /** Without reports to fit the view to, frame the lanes at risk (Bloor W in Etobicoke → Castle Frank, up to Davisville). */
  frameAtRisk() {
    if (this.map.userMoved) return;
    const wide = isWide();
    this.map.fitBounds([[43.642, -79.54], [43.699, -79.364]], { paddingTopLeft: wide ? [60, 60] : [20, 70], paddingBottomRight: wide ? [60, 60] : [20, 90] }); // prettier-ignore
  }

  /** Moves the map to a report, stretch or event and opens its popup. */
  focus(id: string) {
    const d = this.drawn.get(id);
    if (!d) return;
    this.map.userMoved = true;
    if (d.latlngs) {
      const wide = isWide();
      this.map.fitBounds(d.latlngs, { paddingTopLeft: wide ? [80, 80] : [40, 90], paddingBottomRight: wide ? [80, 80] : [40, 120], maxZoom: 16 }); // prettier-ignore
      setTimeout(() => d.overlay.openPopup(), 150);
    } else if (d.coords) {
      this.map.flyTo(d.coords, 16);
      setTimeout(() => d.overlay.openPopup(), 700);
    }
  }

  /** Desktop: hovering a card in the list shows its marker's label. */
  showTooltip(id: string, on: boolean) {
    const d = this.drawn.get(id);
    if (d) {
      if (on) d.overlay.openTooltip();
      else d.overlay.closeTooltip();
    }
  }

  /** Call when the map becomes visible again (its tab was hidden). */
  invalidateSize() {
    this.map.invalidateSize();
  }
}
