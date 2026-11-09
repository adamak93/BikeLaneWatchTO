/* The main map: creating it, framing it and moving it to a report or stretch of work. */
import VectorMap from './vector-map.js';
import { $, isWide } from '../lib/dom.js';
import { C, LIVE, state } from '../state.js';
import { toggleSheet } from './sheet.js';

const BASEMAP_VERSION = '2026-10-29'; // tools/release.mjs stamps a content hash here; bump after re-running tools/build-basemap.py

export function initMap() {
  VectorMap.load('/basemap/', BASEMAP_VERSION);
  // The ◎ "show my location" button only helps with finding crews nearby, so it's there only with live reports.
  const map = new VectorMap($('#map-view'), { center: C.MAP_CENTER, zoom: C.MAP_ZOOM, locate: LIVE, label: LIVE ? 'Map of crew reports' : 'Map of the bike lanes at risk' });
  map.layer('lanes'); map.layer('city'); map.layer('works'); map.layer('cams'); map.layer('items'); map.layer('event'); // draw order: lanes at risk and removed, City work, removal work, cameras, reports, the event pin
  map.setLayerVisible('cams', false);
  state.map = map;
}

/** Without reports to fit the view to, frame the lanes at risk (Bloor W in Etobicoke → Castle Frank, up to Davisville). */
export function frameAtRisk() {
  const wide = isWide();
  state.map.fitBounds([[43.6420, -79.5400], [43.6990, -79.3640]], { paddingTopLeft: wide ? [60, 60] : [20, 70], paddingBottomRight: wide ? [60, 60] : [20, 90] });
}

export function flyTo(coords, zoom = 16) { state.map.userMoved = true; state.map.flyTo(coords, zoom); }

/** A report, stretch of removal work, City work or an event, by id. */
export const findAny = (id) => state.items.find((x) => x.id === id) || state.works.find((w) => w.id === id) || state.cityWork.find((w) => w.id === id) || state.events.find((e) => e.id === id);
/** Its marker or line on the map. */
export const overlayFor = (id) => state.markers.get(id) || findAny(id)?.line;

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
    setTimeout(() => overlayFor(x.id)?.openPopup(), 700);
  }
}
