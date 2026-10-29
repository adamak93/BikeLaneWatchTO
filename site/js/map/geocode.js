/* "Bloor & Spadina" or a street address → coordinates. Intersections are found offline in the
 * basemap; only plain addresses ask OpenStreetMap's Nominatim (cached, at most one request a second).
 */
import VectorMap from './vector-map.js';
import { sleep, store } from '../lib/dom.js';

const BOX = { s: 43.55, n: 43.90, w: -79.70, e: -79.05 };
const ABBR = { st: 'Street', ave: 'Avenue', av: 'Avenue', rd: 'Road', blvd: 'Boulevard', dr: 'Drive', cres: 'Crescent', pl: 'Place', ct: 'Court', pkwy: 'Parkway', w: 'West', e: 'East', n: 'North', s: 'South' };
const expand = (s) => s.trim().replace(/\./g, '').split(/\s+/).map((w) => ABBR[w.toLowerCase()] || w).join(' ');

const cache = store.get('geo:v2', {});
let lastNominatim = 0;

async function nominatim(q) {
  const wait = 1100 - (Date.now() - lastNominatim);
  if (wait > 0) await sleep(wait);
  lastNominatim = Date.now();
  const d = await (await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=ca&bounded=1&viewbox=${BOX.w},${BOX.n},${BOX.e},${BOX.s}&q=${encodeURIComponent(q)}`)).json();
  return d[0] ? [+d[0].lat, +d[0].lon] : null;
}

/** Resolves to { coords, approx } or null. */
export async function geocode(where) {
  const key = where.toLowerCase().trim();
  if (key in cache) return cache[key];
  let res = null;
  const parts = where.split(/\s+(?:&|and|at|@|\/)\s+|\s*[&@/]\s*/i).filter(Boolean);
  try {
    if (parts.length === 2) { const pt = await VectorMap.findIntersection(parts[0], parts[1]); if (pt) res = { coords: pt, approx: false }; }
    if (!res) { const pt = await nominatim(`${expand(where)}, Toronto`); if (pt) res = { coords: pt, approx: false }; }
    if (!res && parts.length === 2) { const pt = await nominatim(`${expand(parts[0])}, Toronto`); if (pt) res = { coords: pt, approx: true }; }
  } catch (e) { console.warn('geocode failed', where, e); return null; }
  cache[key] = res;
  store.set('geo:v2', cache);
  return res;
}
