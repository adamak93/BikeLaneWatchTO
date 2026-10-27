// City of Toronto road restrictions → removal work on the Bill 212 bike lanes.
// Pure functions (no network, no Cloudflare APIs), so they're tested directly. Port of v1's
// worker/permits.js, with the matching rules from the accuracy audit (docs/accuracy-audit.md).
//
// The feed is ~4 MB, uncompressed, and has carried at least one invalid JSON escape. Parsing all of
// it would blow the Workers Free plan's 10 ms CPU budget, so we find the few records on our streets
// with a cheap string scan and parse only those.
import { CORRIDOR_ROADS, corridorAt } from '../shared/corridors.ts';
import { CITY_MAP_URL } from '../shared/sources.ts';
import type { LatLng, Source, Work } from '../shared/types.ts';

export const FEED_URL = 'https://secure.toronto.ca/opendata/cart/road_restrictions/v3?format=json';

/** One record in the City's feed (only the fields we read). */
export interface PermitRecord {
  id: string;
  road: string;
  name?: string | null;
  latitude?: string | null;
  longitude?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  contractor?: string | null;
  description?: string | null;
  specialEvent?: string | null;
  fromRoad?: string | null;
  toRoad?: string | null;
  atRoad?: string | null;
  maxImpact?: string | null;
  geoPolyline?: string | null;
}

// Wording that means the lane layout itself changes. The Oct 2026 Bloor removal permit read:
// "Removal of asphalt and line marking. New asphalt and line configuration works."
const STRONG =
  /line configuration|lane (configuration|reconfiguration|conversion)|reconfigur|bike ?lanes?|cycle ?tracks?|bikeway|bollards?|curb remov/i;
// Wording that could be removal or ordinary repainting: a person checks it (the `review` list).
const WEAK = /line (marking|markings|painting)|pavement marking|cycling|bicycle/i;
// "No impact to pedestrians, bicycles…" mentions bikes without changing the lanes.
const NEGATED = /no impact to[^.]*\b(bike|bicycl|cycl)/i;
const NOT_WORK = /marathon|parade|festival|filming|special event/i;
const KEEP_ENDED_DAYS = 60;

const fixEscapes = (s: string) => s.replace(/\\(?!["\\/bfnrtu])/g, '\\\\');

/** Raw records whose `road` is on a corridor, without parsing the whole feed. */
export function corridorRecords(text: string): PermitRecord[] {
  const out: PermitRecord[] = [];
  const seen = new Set<number>();
  const lastClose = text.lastIndexOf(']');
  for (const road of CORRIDOR_ROADS) {
    // indexOf is far cheaper than a regex over 4 MB.
    const needle = `"road":${JSON.stringify(road)}`;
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
        out.push(JSON.parse(fixEscapes(slice)) as PermitRecord);
      } catch {
        // Skip one malformed record, keep the rest.
      }
    }
  }
  return out;
}

export function classify(r: PermitRecord): 'removal' | 'review' | null {
  if (!corridorAt(r.road, Number(r.latitude), Number(r.longitude))) return null;
  const description = r.description ?? '';
  if (r.specialEvent === 'Yes' || NOT_WORK.test(`${description} ${r.name ?? ''}`)) return null;
  const negated = NEGATED.test(description);
  if (STRONG.test(description) && !negated) return 'removal';
  if (WEAK.test(description) && !negated) return 'review';
  if (r.maxImpact === 'High') return 'review';
  return null;
}

/** The feed's "[lng,lat],[lng,lat]" string → [lat, lng] points. */
export function polyline(g: string | null | undefined): LatLng[] {
  let pts: unknown[];
  try {
    pts = JSON.parse(`[${g ?? ''}]`) as unknown[];
  } catch {
    return [];
  }
  const out: LatLng[] = [];
  for (const p of pts) {
    if (!Array.isArray(p)) continue;
    const ll: LatLng = [Math.round(p[1] * 1e5) / 1e5, Math.round(p[0] * 1e5) / 1e5];
    const last = out[out.length - 1];
    const repeat = last && last[0] === ll[0] && last[1] === ll[1];
    if (Number.isFinite(ll[0]) && Number.isFinite(ll[1]) && !repeat) out.push(ll);
  }
  return out;
}

const iso = (ms: string | null | undefined) =>
  ms && Number(ms) ? new Date(Number(ms)).toISOString() : null;
const clean = (d: string | null | undefined) =>
  String(d ?? '')
    .replace(/^Toronto-TMC:\s*/, '')
    .trim();

// No "checked" time on each permit: it would change every run and defeat the Worker's
// write-only-when-changed rule. The app takes it from /api/status's `permits.checked` instead.
export function toWork(r: PermitRecord, firstSeen?: string): Work {
  const from = r.fromRoad || r.atRoad || null;
  const to = r.toRoad || null;
  const start = iso(r.startTime);
  const source: Source = {
    kind: 'city-permit',
    label: `City permit ${r.id}`,
    url: CITY_MAP_URL,
    asOf: start ?? firstSeen ?? '',
    start,
    end: iso(r.endTime),
  };
  return {
    id: `permit-${r.id}`,
    street: r.road,
    from,
    to,
    title: from && to && from !== to ? `${r.road}: ${from} to ${to}` : from ? `${r.road} at ${from}` : (r.name ?? r.road),
    details: clean(r.description),
    latlngs: polyline(r.geoPolyline),
    sources: [source],
    permit: { id: r.id, contractor: r.contractor || null, impact: r.maxImpact || null },
  };
}

/**
 * What the Worker remembers about removal permits between runs. It only changes when a permit
 * appears, changes or disappears, so the Worker doesn't write it to KV on every run.
 */
export type Seen = Record<string, Work & { firstSeen: string; droppedAt?: string }>;

/**
 * One update: today's feed + what we've seen before → removal works for the map. `seen` remembers
 * removal permits, so a stretch can show as ended after the City drops it from the feed.
 */
export function update(text: string, seen: Seen = {}, now = Date.now()) {
  const checked = new Date(now).toISOString();
  const records = corridorRecords(text);
  const current = new Map<string, Work>();
  const review: Work[] = [];
  for (const r of records) {
    const kind = classify(r);
    const id = `permit-${r.id}`;
    if (kind === 'removal') current.set(id, toWork(r, seen[id]?.firstSeen ?? checked));
    else if (kind === 'review') review.push(toWork(r));
  }

  const next: Seen = {};
  for (const [id, entry] of Object.entries(seen)) {
    next[id] = current.has(id) || entry.droppedAt ? entry : { ...entry, droppedAt: checked };
  }
  for (const [id, w] of current) next[id] = { ...w, firstSeen: seen[id]?.firstSeen ?? checked };

  const works: Work[] = [];
  for (const [id, entry] of Object.entries(next)) {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- bookkeeping, not sent to the app
    const { firstSeen, droppedAt, ...w } = entry;
    const dropped = !current.has(id);
    const end = w.sources[0]?.end ? Date.parse(w.sources[0].end) : null;
    // Forget a permit 60 days after it ended, or after the City dropped it if it had no end date.
    const gone = Math.min(end ?? Infinity, droppedAt ? Date.parse(droppedAt) : Infinity);
    if (now - gone > KEEP_ENDED_DAYS * 864e5) {
      delete next[id];
      continue;
    }
    works.push(dropped ? { ...w, sources: w.sources.map((s) => ({ ...s, dropped })) } : w);
  }
  works.sort((a, b) => String(a.sources[0]?.start).localeCompare(String(b.sources[0]?.start)));
  return { works, review, seen: next, scanned: records.length };
}
