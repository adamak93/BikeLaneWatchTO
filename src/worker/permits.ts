// City of Toronto road restrictions → bike lane removal work on the Bill 212 corridors.
// Pure functions (no network, no Cloudflare APIs), so the tests and the dev server can run them.
//
// The feed (https://secure.toronto.ca/opendata/cart/road_restrictions/v3?format=json) is ~4 MB,
// uncompressed, and has carried at least one invalid JSON escape. Parsing all of it would blow
// the Workers Free plan's 10 ms CPU budget, so we find the few records on our streets with a
// cheap string scan and parse only those.
import type { LatLng, Permit, PermitStatus, RemovalPermit } from '../shared/types.ts';

export const FEED_URL = 'https://secure.toronto.ca/opendata/cart/road_restrictions/v3?format=json';
export const CITY_MAP_URL =
  'https://www.toronto.ca/services-payments/streets-parking-transportation/road-restrictions-closures/restrictions-map/';

/** One record in the City's feed. Only the fields we read; numbers often arrive as strings. */
export interface CityRecord {
  id: string;
  road: string;
  name?: string;
  latitude?: string | number;
  longitude?: string | number;
  startTime?: string | number;
  endTime?: string | number;
  contractor?: string;
  description?: string;
  specialEvent?: string;
  fromRoad?: string;
  toRoad?: string;
  atRoad?: string;
  maxImpact?: string;
  geoPolyline?: string;
}

// Keep in step with threatened() in tools/build-basemap.py. Tests get the record's lat and lng.
const CORRIDORS: Record<string, (lat: number, lng: number) => boolean> = {
  'Bloor St W': () => true, // whole Bloor West bikeway
  'Bloor St E': (_lat, lng) => lng <= -79.3675, // Yonge → Castle Frank Rd
  'Yonge St': (lat) => lat >= 43.669 && lat <= 43.699, // Bloor → Davisville
  'University Ave': () => true,
  "Queen's Park": () => true,
  "Queen's Park Cres E": () => true,
  "Queen's Park Cres W": () => true,
  'Avenue Rd': (lat) => lat <= 43.6752, // Bloor → Davenport Rd
};
// Wording the City used for the Bloor removal permit (Oct 2026): "Removal of asphalt and line
// marking. New asphalt and line configuration works." Later phases may be worded differently;
// anything else high-impact on these streets also goes to `review`, for a person to glance at.
// All other work on these streets is `cityWork`: shown on the map in the City's own words, so people
// who see a closed lane can check what it is (water mains, utilities, repaving…).
const REMOVAL =
  /line (marking|markings|configuration|painting)|pavement marking|bike ?lanes?|cycle ?tracks?|bikeway|cycling|bollards?|curb remov|lane (conversion|reconfiguration|configuration)|reconfigur/i;
const NOT_WORK = /marathon|parade|festival|filming|special event/i;
const KEEP_ENDED_DAYS = 60;

const fixEscapes = (s: string) => s.replace(/\\(?!["\\/bfnrtu])/g, '\\\\');

/** Raw records whose `road` is one of the corridors, without parsing the whole feed. */
export function corridorRecords(text: string): CityRecord[] {
  const out: CityRecord[] = [];
  const seen = new Set<number>();
  const lastClose = text.lastIndexOf(']');
  for (const road of Object.keys(CORRIDORS)) {
    // indexOf is far cheaper than a regex over 4 MB
    const needle = `"road":"${road}"`;
    for (let at = text.indexOf(needle); at >= 0; at = text.indexOf(needle, at + needle.length)) {
      const start = text.lastIndexOf('{"id":', at);
      if (start < 0 || seen.has(start)) continue;
      seen.add(start);
      const next = text.indexOf('{"id":', at);
      const slice = text
        .slice(start, next < 0 ? lastClose : next)
        .trim()
        .replace(/,$/, '');
      try {
        out.push(JSON.parse(fixEscapes(slice)) as CityRecord);
      } catch {
        // skip one malformed record, keep the rest
      }
    }
  }
  return out;
}

/** 'removal' (bike lane work), 'review' (high impact, a person should look), 'city' (other work), or null (not work, or not on an at-risk stretch). */
export function classify(r: CityRecord): 'removal' | 'review' | 'city' | null {
  const test = CORRIDORS[r.road];
  if (!test || !test(Number(r.latitude), Number(r.longitude))) return null;
  const text = `${r.description || ''} ${r.name || ''}`;
  if (r.specialEvent === 'Yes' || NOT_WORK.test(text)) return null;
  if (REMOVAL.test(r.description || '')) return 'removal';
  return r.maxImpact === 'High' ? 'review' : 'city';
}

/** The feed's "[lng,lat],[lng,lat]" → [[lat, lng], …], rounded, without repeated points. */
export function polyline(g: string | undefined): LatLng[] {
  let pts: unknown[];
  try {
    pts = JSON.parse(`[${g || ''}]`) as unknown[];
  } catch {
    return [];
  }
  const out: LatLng[] = [];
  for (const p of pts) {
    if (!Array.isArray(p)) continue;
    const ll: LatLng = [Math.round(p[1] * 1e5) / 1e5, Math.round(p[0] * 1e5) / 1e5];
    const last = out[out.length - 1];
    if (Number.isFinite(ll[0]) && Number.isFinite(ll[1]) && !(last && last[0] === ll[0] && last[1] === ll[1]))
      out.push(ll);
  }
  return out;
}

const iso = (ms: string | number | undefined) =>
  ms && Number(ms) ? new Date(Number(ms)).toISOString() : null;
const clean = (d: string | undefined) => String(d || '').replace(/^Toronto-TMC:\s*/, '').trim();

export function toWork(r: CityRecord): Permit {
  const between = r.fromRoad === r.toRoad ? `at ${r.fromRoad}` : `${r.fromRoad} to ${r.toRoad}`;
  return {
    id: `permit-${r.id}`,
    permit: r.id,
    street: r.road,
    from: r.fromRoad || r.atRoad || null,
    to: r.toRoad || null,
    title: r.fromRoad && r.toRoad ? `${r.road}: ${between}` : r.name || r.road,
    details: clean(r.description),
    contractor: r.contractor || null,
    impact: r.maxImpact || null,
    start: iso(r.startTime),
    end: iso(r.endTime),
    latlngs: polyline(r.geoPolyline),
    source: CITY_MAP_URL,
  };
}

/** Removal permits we've seen before, by id, so a stretch can show "permit ended" after the City drops it. */
export type Seen = Record<string, Permit & { firstSeen?: string }>;

/** One update: today's feed + what we've seen before → works for the map. */
export function update(text: string, seen: Seen = {}, now = Date.now()) {
  const records = corridorRecords(text);
  const current = new Map<string, Permit>();
  const review: Permit[] = [];
  const cityWork: Permit[] = [];
  for (const r of records) {
    const kind = classify(r);
    if (kind === 'removal') {
      current.set(`permit-${r.id}`, toWork(r));
      continue;
    }
    if (!kind) continue;
    const w = toWork(r);
    if (kind === 'review') review.push(w);
    if (!w.end || Date.parse(w.end) >= now) cityWork.push(w);
  }
  // Same order every run, so an unchanged feed gives identical output and the Worker doesn't rewrite KV.
  cityWork.sort(
    (a, b) =>
      String(a.start).localeCompare(String(b.start)) || String(a.permit).localeCompare(String(b.permit)),
  );
  const next: Seen = { ...seen };
  for (const [id, w] of current)
    next[id] = { ...w, firstSeen: seen[id]?.firstSeen || new Date(now).toISOString() };

  const works: RemovalPermit[] = [];
  for (const [id, w] of Object.entries(next)) {
    const start = w.start ? Date.parse(w.start) : now;
    const end = w.end ? Date.parse(w.end) : null;
    const ended = !current.has(id) || (end !== null && end < now);
    if (ended && end && now - end > KEEP_ENDED_DAYS * 864e5) {
      delete next[id];
      continue;
    }
    const status: PermitStatus = ended ? 'ended' : start > now ? 'planned' : 'active';
    works.push({ ...w, status });
  }
  const order: Record<PermitStatus, number> = { active: 0, planned: 1, ended: 2 };
  works.sort(
    (a, b) => order[a.status] - order[b.status] || String(a.start).localeCompare(String(b.start)),
  );
  return { works, review, cityWork, seen: next, scanned: records.length };
}
