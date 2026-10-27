// The Bill 212 bike lanes, from corridors.json (the one definition, shared with the basemap builder).
import data from './corridors.json' with { type: 'json' };

export interface Corridor {
  id: string;
  label: string;
  roads: string[];
  /** Longitude range the lanes cover. Absent means no limit. */
  lng?: number[];
  /** Latitude ranges the lanes cover (a street can have more than one stretch). */
  lat?: number[][];
  note: string;
}

export const CORRIDORS: Corridor[] = data.corridors;
export const CORRIDOR_SOURCES: string[] = data.sources;

const within = (v: number, [lo = -Infinity, hi = Infinity]: number[]) => v >= lo && v <= hi;

/** The corridor a point on `road` belongs to, if it's on one of the Bill 212 bike lanes. */
export function corridorAt(road: string, lat: number, lng: number): Corridor | null {
  for (const c of CORRIDORS) {
    if (!c.roads.includes(road)) continue;
    if (c.lng && !within(lng, c.lng)) continue;
    if (c.lat && !c.lat.some((range) => within(lat, range))) continue;
    return c;
  }
  return null;
}

/** Every road name on any corridor (what the permit scan looks for). */
export const CORRIDOR_ROADS = [...new Set(CORRIDORS.flatMap((c) => c.roads))];
