/* The main map: creating it, framing it and moving it to a report or stretch of work. */
import VectorMap from './vector-map.js';
import { $, isWide } from '../lib/dom.js';
import { C, state } from '../state.js';
import { toggleSheet } from './sheet.js';

const BASEMAP_VERSION = '2026-10-29'; // tools/release.mjs stamps a content hash here; bump after re-running tools/build-basemap.py

export function initMap() {
  VectorMap.load('map/', BASEMAP_VERSION);
  const map = new VectorMap($('#map-view'), { center: C.MAP_CENTER, zoom: C.MAP_ZOOM, locate: true, label: 'Map of crew reports' });
  map.layer('works'); map.layer('cams'); map.layer('items'); // draw order: works, cameras, reports
  map.setLayerVisible('cams', false);
  state.map = map;
}

/** Without reports to fit the view to, frame the lanes at risk (Bloor W in Etobicoke → Castle Frank, up to Davisville). */
export function frameAtRisk() {
  const wide = isWide();
  state.map.fitBounds([[43.6420, -79.5400], [43.6990, -79.3640]], { paddingTopLeft: wide ? [60, 60] : [20, 70], paddingBottomRight: wide ? [60, 60] : [20, 90] });
}

export function flyTo(coords, zoom = 16) { state.map.userMoved = true; state.map.flyTo(coords, zoom); }

/** A report or stretch of work by id. */
export const findAny = (id) => state.items.find((x) => x.id === id) || state.works.find((w) => w.id === id);
/** Its marker or line on the map. */
export const overlayFor = (id) => state.markers.get(id) || state.works.find((w) => w.id === id)?.line;

export function focusOnMap(x) {
  const { map } = state;
  toggleSheet(false);
  if (x.latlngs) { // works: show the whole stretch
    map.userMoved = true;
    const wide = isWide();
    map.fitBounds(x.latlngs, { paddingTopLeft: wide ? [80, 80] : [40, 90], paddingBottomRight: wide ? [80, 80] : [40, 120], maxZoom: 16 });
    setTimeout(() => x.line.openPopup(), 150);
  } else if (x.coords) {
    flyTo(x.coords);
    setTimeout(() => state.markers.get(x.id)?.openPopup(), 700);
  }
}
