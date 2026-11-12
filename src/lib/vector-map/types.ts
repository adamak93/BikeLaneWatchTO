/* Shapes shared across the map modules. */
export type { LatLng } from '../../types/geo'

/** A point in map units ("world" space): projected metres ÷ the basemap's quantum, y pointing down. */
export type Point = [number, number]

/** [minX, minY, maxX, maxY] in map units. */
export type Bbox = [number, number, number, number]

/** How lat/lng becomes map units. Comes from the basemap file (tools/build-basemap.py). */
export interface Projection {
  /** Quantum: map units are this many metres. */
  q: number
  lat0: number
  lng0: number
  /** Metres per degree of longitude / latitude at Toronto. */
  kx: number
  ky: number
}

/** basemap/core.json and basemap/streets.json, as written by tools/build-basemap.py. */
export interface BasemapJson {
  v: number
  q?: number
  lat0?: number
  lng0?: number
  kx?: number
  ky?: number
  bbox?: Bbox
  names: string[]
  /** Road class → lines. Each line is [nameIndex or -1, x0, y0, dx1, dy1, dx2, dy2…] (delta-encoded). */
  lines: Record<string, number[][]>
  /** Rings and lines, delta-encoded from the first point. */
  water?: { lake: number[][]; islands: number[][]; shore: number[][] }
}

/** One loaded file, ready to draw: road paths grouped by class and 2 km cell, plus water. */
export interface BasemapPart {
  /** [road class, SVG path data] */
  chunks: [string, string][]
  water: { lake: string[]; islands: string[]; shore: string[] } | null
}

/** A named street line, kept for labels and offline intersection lookup. */
export interface StreetLine {
  /** Road class: x expressway, a arterial, m major, c collector, l local, t at-risk lane… */
  cls: string
  name: string
  /** Flat [x0, y0, x1, y1, …] in map units. */
  pts: number[]
  bbox: Bbox
}
