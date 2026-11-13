/* Shared by the checks: paths, distances, and loading the basemap from public/ under Node. */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { vi } from 'vitest'
import { basemapSettled, loadBasemap } from '../src/lib/vector-map/basemap'
import type { LatLng } from '../src/types/geo'

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
export const PUBLIC = path.join(ROOT, 'public')
export const DIST = path.join(ROOT, 'dist')
export const SRC = path.join(ROOT, 'src')

/** Every file under `dir` (recursively), as absolute paths. */
export const filesUnder = (dir: string): string[] =>
  fs.readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((d) => d.isFile())
    .map((d) => path.join(d.parentPath, d.name))

/** Within `metres` of each other. */
export function near(a: LatLng, b: LatLng, metres: number): boolean {
  const dy = (a[0] - b[0]) * 110540
  const dx = (a[1] - b[1]) * 111320 * Math.cos((a[0] * Math.PI) / 180)
  return Math.hypot(dx, dy) <= metres
}

/** Length of a line in km. */
export const lineKm = (pts: LatLng[]): number => pts.slice(1).reduce((sum, p, i) => {
  const q = pts[i]
  const dy = (p[0] - q[0]) * 110.54
  const dx = (p[1] - q[1]) * 111.32 * Math.cos((p[0] * Math.PI) / 180)
  return sum + Math.hypot(dx, dy)
}, 0)

/** Loads the basemap the way the site does, answering its fetches ('/basemap/core.json') from public/. */
export async function loadMapFromPublic(): Promise<void> {
  vi.stubGlobal('fetch', async (url: string) => {
    const file = path.join(PUBLIC, String(url).split('?')[0])
    const ok = fs.existsSync(file)
    return { ok, status: ok ? 200 : 404, json: async () => JSON.parse(fs.readFileSync(file, 'utf8')) }
  })
  try {
    await loadBasemap('/basemap/')
    await basemapSettled()
  } finally {
    vi.unstubAllGlobals()
  }
}
