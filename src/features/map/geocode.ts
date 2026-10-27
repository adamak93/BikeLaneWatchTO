// Turning street names into map positions. Intersections ("Bloor & Spadina") are found offline in
// the basemap; only plain street addresses go to OpenStreetMap's Nominatim. Port of v1's app.js.
import { BOX } from '../../shared/core.ts';
import type { LatLng, Work } from '../../shared/types.ts';
import { load, save } from '../../lib/storage.ts';
import { VectorMap } from './vector-map.js';

const CACHE_KEY = 'geo:v2'; // same key as v1, so returning visitors keep their cache
const ABBR: Record<string, string> = {
  st: 'Street',
  ave: 'Avenue',
  av: 'Avenue',
  rd: 'Road',
  blvd: 'Boulevard',
  dr: 'Drive',
  cres: 'Crescent',
  pl: 'Place',
  ct: 'Court',
  pkwy: 'Parkway',
  w: 'West',
  e: 'East',
  n: 'North',
  s: 'South',
};
const expand = (s: string) =>
  s
    .trim()
    .replace(/\./g, '')
    .split(/\s+/)
    .map((w) => ABBR[w.toLowerCase()] ?? w)
    .join(' ');

export interface Geocoded {
  coords: LatLng;
  /** Only one of the two streets could be found. */
  approx: boolean;
}

const cache = load<Record<string, Geocoded | null>>(CACHE_KEY, {});
let lastNominatim = 0;

/** Nominatim's usage policy: at most one request a second. */
async function nominatim(q: string): Promise<LatLng | null> {
  const wait = 1100 - (Date.now() - lastNominatim);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastNominatim = Date.now();
  const params = new URLSearchParams({
    format: 'jsonv2',
    limit: '1',
    countrycodes: 'ca',
    bounded: '1',
    viewbox: `${BOX.w},${BOX.n},${BOX.e},${BOX.s}`,
    q,
  });
  const d = (await (
    await fetch(`https://nominatim.openstreetmap.org/search?${params}`)
  ).json()) as {
    lat: string;
    lon: string;
  }[];
  return d[0] ? [Number(d[0].lat), Number(d[0].lon)] : null;
}

/** "Bloor St W & Islington Ave" → a position, or null. Cached on this device. */
export async function geocode(where: string): Promise<Geocoded | null> {
  const key = where.toLowerCase().trim();
  if (key in cache) return cache[key] ?? null;
  const parts = where.split(/\s+(?:&|and|at|@|\/)\s+|\s*[&@/]\s*/i).filter(Boolean);
  let res: Geocoded | null = null;
  try {
    if (parts.length === 2) {
      const pt = await VectorMap.findIntersection(parts[0]!, parts[1]!);
      if (pt) res = { coords: pt, approx: false };
    }
    if (!res) {
      const pt = await nominatim(`${expand(where)}, Toronto`);
      if (pt) res = { coords: pt, approx: false };
    }
    if (!res && parts.length === 2) {
      const pt = await nominatim(`${expand(parts[0]!)}, Toronto`);
      if (pt) res = { coords: pt, approx: true };
    }
  } catch (e) {
    console.warn('geocode failed', where, e);
    return null;
  }
  cache[key] = res;
  save(CACHE_KEY, cache);
  return res;
}

/**
 * Fills in the points along the street for works that don't have them (hand-entered works), from
 * the street and cross-street names. Works that can't be placed stay in the list without a line on
 * the map: the information is still true even if we can't draw it.
 */
export function placeWorks(works: Work[]): Promise<Work[]> {
  return Promise.all(
    works.map(async (w) => {
      if (w.latlngs.length > 1 || !w.from || !w.to) return w;
      const latlngs = await VectorMap.streetBetween(w.street, w.from, w.to).catch(() => null);
      if (!latlngs)
        console.warn('Removal work: could not place', `${w.street} between ${w.from} and ${w.to}`);
      return latlngs ? { ...w, latlngs } : w;
    }),
  );
}
