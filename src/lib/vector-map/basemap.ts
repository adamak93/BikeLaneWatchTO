/* The basemap data: downloaded once (core.json, then streets.json) and shared by every map on the page.
 * Also owns the projection between lat/lng and map units, since the file defines it.
 */
import type { LatLng } from '../../types/geo'
import { bboxOf } from './geometry'
import type { BasemapJson, BasemapPart, Bbox, Point, Projection, StreetLine } from './types'

/** Road paths are grouped into cells this big (map units; 500 × 4 m = 2 km) so each SVG path stays small. */
const CELL = 500

const store = {
  // Defaults until core.json arrives (the same values it contains).
  proj: { q: 4, lat0: 43.7, lng0: -79.4, kx: 111320 * Math.cos((43.7 * Math.PI) / 180), ky: 110540 } as Projection,
  bbox: [0, 0, 0, 0] as Bbox,
  parts: [] as BasemapPart[],
  lines: [] as StreetLine[],
  /** Goes up each time a file loads, so caches built from `lines` (labels, street index) know to rebuild. */
  revision: 0,
  listeners: new Set<(part: BasemapPart) => void>(),
  core: null as Promise<void> | null,
  streets: null as Promise<void> | null,
}

export function project(lat: number, lng: number): Point {
  const p = store.proj
  return [((lng - p.lng0) * p.kx) / p.q, ((p.lat0 - lat) * p.ky) / p.q]
}

export function unproject(x: number, y: number): LatLng {
  const p = store.proj
  return [p.lat0 - (y * p.q) / p.ky, p.lng0 + (x * p.q) / p.kx]
}

store.bbox = [...project(43.86, -79.64), ...project(43.58, -79.11)] as Bbox

export const projection = (): Projection => store.proj
/** The area the map can be panned within. */
export const worldBounds = (): Bbox => store.bbox
export const streetLines = (): StreetLine[] => store.lines
export const basemapRevision = (): number => store.revision

/** Delta-encoded numbers from `start` → SVG path data and absolute points. */
function decodeLine(flat: number[], start: number): { d: string; pts: number[] } {
  let x = flat[start], y = flat[start + 1]
  const pts = [x, y]
  let d = `M${x} ${y}l`
  for (let i = start + 2; i < flat.length; i += 2) {
    x += flat[i]; y += flat[i + 1]
    pts.push(x, y)
    d += `${flat[i]} ${flat[i + 1]} `
  }
  return { d, pts }
}

function ingest(json: BasemapJson): void {
  if (json.q && json.lat0 != null && json.lng0 != null && json.kx && json.ky) {
    store.proj = { q: json.q, lat0: json.lat0, lng0: json.lng0, kx: json.kx, ky: json.ky }
  }
  if (json.bbox) store.bbox = json.bbox

  const chunks = new Map<string, string[]>()
  const add = (key: string, d: string) => {
    const a = chunks.get(key)
    if (a) a.push(d)
    else chunks.set(key, [d])
  }
  for (const [cls, lines] of Object.entries(json.lines)) {
    for (const line of lines) {
      if (line.length < 5) continue
      const { d, pts } = decodeLine(line, 1)
      const cell = `${Math.floor(pts[0] / CELL)},${Math.floor(pts[1] / CELL)}`
      add(`${cls}|${cell}`, d)
      if (cls === 't') add(`tg|${cell}`, d) // at-risk lanes are drawn twice: a glow under the line
      if (line[0] >= 0) store.lines.push({ cls, name: json.names[line[0]], pts, bbox: bboxOf(pts) })
    }
  }

  const part: BasemapPart = { chunks: [...chunks].map(([k, arr]) => [k.split('|')[0], arr.join('')]), water: null }
  if (json.water) {
    const ring = (f: number[]) => (f.length >= 8 ? `${decodeLine(f, 0).d}Z` : null)
    const notNull = (s: string | null): s is string => s !== null
    part.water = {
      lake: json.water.lake.map(ring).filter(notNull),
      islands: json.water.islands.map(ring).filter(notNull),
      shore: json.water.shore.filter((f) => f.length >= 4).map((f) => decodeLine(f, 0).d),
    }
  }
  store.parts.push(part)
  store.revision++
  store.listeners.forEach((fn) => fn(part))
}

/**
 * Starts downloading the basemap (once; later calls return the same promise). Resolves when the main
 * roads are in; local streets follow on their own. `version` is added as ?v= to bust caches.
 */
export function loadBasemap(base = '/basemap/', version = ''): Promise<void> {
  if (store.core) return store.core
  const get = async (name: string): Promise<BasemapJson> => {
    const r = await fetch(`${base}${name}.json${version ? `?v=${version}` : ''}`)
    if (!r.ok) throw new Error(`${name}.json: HTTP ${r.status}`)
    return r.json()
  }
  store.core = get('core').then(ingest)
  store.streets = store.core.then(() => get('streets')).then(ingest)
  store.streets.catch((e) => console.warn('Street detail failed to load', e))
  return store.core
}

/** Waits for everything that's going to load. Rejects only if the main file failed. */
export async function basemapSettled(): Promise<void> {
  await store.core
  await store.streets?.catch(() => {})
}

/** Calls `fn` with each loaded file, now and as more arrive. Returns a function that stops it. */
export function onBasemapPart(fn: (part: BasemapPart) => void): () => void {
  store.parts.forEach(fn)
  store.listeners.add(fn)
  return () => { store.listeners.delete(fn) }
}
