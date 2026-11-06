/* The basemap's data: public/basemap/core.json + streets.json, loaded once and shared by every map.
 * Also the projection between [lat, lng] and map units. Needs no DOM, so it runs under Node in tests.
 */
import type { LatLng } from '../../shared/types.ts';
import { bboxOf, type Box, type Pt } from './geometry.ts';

const CELL = 500; // spatial chunk size in map units (2 km)
// Labels: spacing between repeats (map units) and the coarsest metres-per-pixel they appear at.
const LABEL: Record<string, { rank: number; every: number; mpp: number }> = {
  x: { rank: 0, every: 500, mpp: 30 },
  a: { rank: 1, every: 180, mpp: 22 },
  m: { rank: 2, every: 160, mpp: 12 },
  c: { rank: 3, every: 150, mpp: 6 },
  l: { rank: 4, every: 150, mpp: 3.2 },
};

/** The basemap files' format (written by tools/build-basemap.py). Lines are [nameIndex, x, y, dx, dy, …]. */
interface BasemapJson {
  q?: number;
  lat0?: number;
  lng0?: number;
  kx?: number;
  ky?: number;
  bbox?: Box;
  names: string[];
  lines: Record<string, number[][]>;
  water?: { lake: number[][]; islands: number[][]; shore: number[][] };
}
/** One loaded file, as SVG path data ready to draw: road chunks as [class, d] and water rings. */
export interface Part {
  chunks: [string, string][];
  water: { lake: string[]; islands: string[]; shore: string[] } | null;
}
export interface StreetLine {
  cls: string;
  name: string;
  pts: number[];
  bbox: Box;
}
interface LabelCandidate {
  x: number;
  y: number;
  ang: number;
  name: string;
  rank: number;
  mpp: number;
  len: number;
}

export const store = {
  proj: {
    q: 4,
    lat0: 43.7,
    lng0: -79.4,
    kx: 111320 * Math.cos((43.7 * Math.PI) / 180),
    ky: 110540,
  },
  bbox: [0, 0, 0, 0] as Box,
  parts: [] as Part[],
  lines: [] as StreetLine[],
  labels: null as LabelCandidate[] | null,
  index: null as Map<string, StreetLine[]> | null,
  subs: new Set<(part: Part) => void>(),
  ready: null as Promise<void> | null,
  streets: null as Promise<void> | null,
};
export const project = (lat: number, lng: number): Pt => [
  ((lng - store.proj.lng0) * store.proj.kx) / store.proj.q,
  ((store.proj.lat0 - lat) * store.proj.ky) / store.proj.q,
];
export const unproject = (x: number, y: number): LatLng => [
  store.proj.lat0 - (y * store.proj.q) / store.proj.ky,
  store.proj.lng0 + (x * store.proj.q) / store.proj.kx,
];
store.bbox = [...project(43.86, -79.64), ...project(43.58, -79.11)];

function decode(flat: number[], start: number) {
  let x = flat[start]!;
  let y = flat[start + 1]!;
  const pts = [x, y];
  let d = `M${x} ${y}l`;
  for (let i = start + 2; i < flat.length; i += 2) {
    x += flat[i]!;
    y += flat[i + 1]!;
    pts.push(x, y);
    d += `${flat[i]} ${flat[i + 1]} `;
  }
  return { d, pts };
}
function ingest(json: BasemapJson) {
  if (json.q)
    store.proj = { q: json.q, lat0: json.lat0!, lng0: json.lng0!, kx: json.kx!, ky: json.ky! };
  if (json.bbox) store.bbox = json.bbox;
  const chunks = new Map<string, string[]>();
  const add = (key: string, d: string) => {
    const a = chunks.get(key);
    if (a) a.push(d);
    else chunks.set(key, [d]);
  };
  for (const [cls, lines] of Object.entries(json.lines)) {
    for (const line of lines) {
      if (line.length < 5) continue;
      const { d, pts } = decode(line, 1);
      const cell = `${Math.floor(pts[0]! / CELL)},${Math.floor(pts[1]! / CELL)}`;
      add(`${cls}|${cell}`, d);
      if (cls === 't') add(`tg|${cell}`, d); // the at-risk lanes also get a soft glow underneath
      if (line[0]! >= 0)
        store.lines.push({ cls, name: json.names[line[0]!]!, pts, bbox: bboxOf(pts) });
    }
  }
  const part: Part = {
    chunks: [...chunks].map(([k, arr]): [string, string] => [k.split('|')[0]!, arr.join('')]),
    water: null,
  };
  if (json.water) {
    const ring = (f: number[]) => (f.length >= 8 ? `${decode(f, 0).d}Z` : null);
    part.water = {
      lake: json.water.lake.map(ring).filter((d): d is string => !!d),
      islands: json.water.islands.map(ring).filter((d): d is string => !!d),
      shore: json.water.shore.filter((f) => f.length >= 4).map((f) => decode(f, 0).d),
    };
  }
  store.parts.push(part);
  store.labels = null;
  store.index = null;
  store.subs.forEach((fn) => fn(part));
}

/** Every place a street name could go, most important first. Cached until more data loads. */
export function labelCandidates() {
  if (store.labels) return store.labels;
  const out: LabelCandidate[] = [];
  for (const ln of store.lines) {
    const cfg = LABEL[ln.cls];
    if (!cfg) continue;
    const p = ln.pts;
    const segs: number[] = [];
    let total = 0;
    for (let i = 2; i < p.length; i += 2) {
      const L = Math.hypot(p[i]! - p[i - 2]!, p[i + 1]! - p[i - 1]!);
      segs.push(L);
      total += L;
    }
    if (total < 25) continue;
    const n = Math.max(1, Math.floor(total / cfg.every));
    for (let k = 0; k < n; k++) {
      const target = (total * (k + 0.5)) / n;
      let acc = 0;
      for (let i = 0; i < segs.length; i++) {
        if (acc + segs[i]! >= target) {
          const t = segs[i] ? (target - acc) / segs[i]! : 0;
          const dx = p[2 * i + 2]! - p[2 * i]!;
          const dy = p[2 * i + 3]! - p[2 * i + 1]!;
          let ang = (Math.atan2(dy, dx) * 180) / Math.PI;
          if (ang > 90) ang -= 180;
          else if (ang < -90) ang += 180;
          out.push({
            x: p[2 * i]! + t * dx,
            y: p[2 * i + 1]! + t * dy,
            ang,
            name: ln.name,
            rank: cfg.rank,
            mpp: cfg.mpp,
            len: total,
          });
          break;
        }
        acc += segs[i]!;
      }
    }
  }
  out.sort((a, b) => a.rank - b.rank || b.len - a.len);
  return (store.labels = out);
}

/**
 * Starts downloading the basemap (main roads first, then local streets). Safe to call more than once.
 * `version` busts the browser cache when the files change (vite.config.ts stamps a content hash).
 */
export function loadBasemap(base = '/basemap/', version = '') {
  if (store.ready) return store.ready;
  const get = (n: string) =>
    fetch(`${base}${n}.json${version ? `?v=${version}` : ''}`).then((r) => {
      if (!r.ok) throw new Error(`${n}.json: HTTP ${r.status}`);
      return r.json() as Promise<BasemapJson>;
    });
  store.ready = get('core').then(ingest);
  store.ready.catch((e) => console.warn('Basemap failed to load', e)); // the map stays blank; lookups resolve to nothing
  store.streets = store.ready.then(() => get('streets')).then(ingest);
  store.streets.catch((e) => console.warn('Street detail failed to load', e));
  return store.ready;
}
