/* "Bloor & Spadina" or a street address → coordinates. Intersections are found offline in the
 * basemap; only plain addresses ask OpenStreetMap's Nominatim (cached, at most one request a second).
 */
import { BOX } from '../../shared/core.ts';
import type { LatLng } from '../../shared/types.ts';
import { storage } from '../../utils/storage.ts';
import { findIntersection } from './intersections.ts';

export interface GeocodeResult {
  coords: LatLng;
  /** Only the first street could be found, not the intersection */
  approx: boolean;
}

const ABBR: Record<string, string> = { st: 'Street', ave: 'Avenue', av: 'Avenue', rd: 'Road', blvd: 'Boulevard', dr: 'Drive', cres: 'Crescent', pl: 'Place', ct: 'Court', pkwy: 'Parkway', w: 'West', e: 'East', n: 'North', s: 'South' }; // prettier-ignore
const expand = (s: string) =>
  s
    .trim()
    .replace(/\./g, '')
    .split(/\s+/)
    .map((w) => ABBR[w.toLowerCase()] || w)
    .join(' ');

const CACHE_KEY = 'geo:v2';
const cache = storage.get<Record<string, GeocodeResult | null>>(CACHE_KEY, {});
let lastNominatim = 0;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function nominatim(q: string): Promise<LatLng | null> {
  const wait = 1100 - (Date.now() - lastNominatim);
  if (wait > 0) await sleep(wait);
  lastNominatim = Date.now();
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=ca&bounded=1&viewbox=${BOX.w},${BOX.n},${BOX.e},${BOX.s}&q=${encodeURIComponent(q)}`;
  const d = (await (await fetch(url)).json()) as { lat: string; lon: string }[];
  return d[0] ? [+d[0].lat, +d[0].lon] : null;
}

/** Splits "Bloor St W & Spadina", "Bloor and Spadina", "Bloor @ Spadina"… into its two streets. */
export const intersectionParts = (where: string) =>
  where.split(/\s+(?:&|and|at|@|\/)\s+|\s*[&@/]\s*/i).filter(Boolean);

/** Resolves to the place, or null if it can't be found (remembered, so it isn't looked up again). */
export async function geocode(where: string): Promise<GeocodeResult | null> {
  const key = where.toLowerCase().trim();
  if (key in cache) return cache[key] ?? null;
  let res: GeocodeResult | null = null;
  const parts = intersectionParts(where);
  try {
    if (parts.length === 2) {
      const pt = await findIntersection(parts[0]!, parts[1]!);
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
  storage.set(CACHE_KEY, cache);
  return res;
}
