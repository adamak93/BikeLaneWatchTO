/* "Bloor & Spadina" or a street address → coordinates. Intersections are found offline in the basemap;
 * only plain addresses ask OpenStreetMap's Nominatim (cached in this browser, at most one request a second).
 */
import { findIntersection } from '../lib/vector-map'
import type { LatLng } from '../types/geo'
import { store } from '../utils/storage'

export interface GeocodeResult {
  coords: LatLng
  /** Only the street was found, not the exact spot. */
  approx: boolean
}

const BOX = { s: 43.55, n: 43.9, w: -79.7, e: -79.05 }
const ABBR: Record<string, string> = {
  st: 'Street', ave: 'Avenue', av: 'Avenue', rd: 'Road', blvd: 'Boulevard', dr: 'Drive', cres: 'Crescent', pl: 'Place',
  ct: 'Court', pkwy: 'Parkway', w: 'West', e: 'East', n: 'North', s: 'South',
}
const expand = (s: string) => s.trim().replace(/\./g, '').split(/\s+/).map((w) => ABBR[w.toLowerCase()] || w).join(' ')

const CACHE_KEY = 'geo:v2'
/** Places kept in this browser; the oldest are dropped past this. */
const CACHE_MAX = 200
const cache = store.get<Record<string, GeocodeResult | null>>(CACHE_KEY, {})
let lastNominatim = 0
/** After Nominatim fails (offline, rate-limited, down), leave it alone for a while instead of retrying every refresh. */
const PAUSE_MS = 10 * 60e3
let pausedUntil = 0

async function nominatim(q: string): Promise<LatLng | null> {
  if (Date.now() < pausedUntil) throw new Error('Nominatim paused after a failure')
  const wait = 1100 - (Date.now() - lastNominatim)
  if (wait > 0) await new Promise((r) => setTimeout(r, wait))
  lastNominatim = Date.now()
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=ca&bounded=1&viewbox=${BOX.w},${BOX.n},${BOX.e},${BOX.s}&q=${encodeURIComponent(q)}`
  try {
    const res = await fetch(url)
    if (!res.ok) throw new Error(`Nominatim: HTTP ${res.status}`)
    const d = (await res.json()) as { lat: string; lon: string }[]
    return d[0] ? [+d[0].lat, +d[0].lon] : null
  } catch (e) {
    pausedUntil = Date.now() + PAUSE_MS
    throw e
  }
}

function remember(key: string, res: GeocodeResult | null) {
  delete cache[key] // re-added at the end, so the oldest entries are first
  cache[key] = res
  const keys = Object.keys(cache)
  for (const k of keys.slice(0, Math.max(0, keys.length - CACHE_MAX))) delete cache[k]
  store.set(CACHE_KEY, cache)
}

/** Resolves to the coordinates, or null if nothing was found. */
export async function geocode(where: string): Promise<GeocodeResult | null> {
  const key = where.toLowerCase().trim()
  if (key in cache) return cache[key]
  let res: GeocodeResult | null = null
  const parts = where.split(/\s+(?:&|and|at|@|\/)\s+|\s*[&@/]\s*/i).filter(Boolean)
  try {
    if (parts.length === 2) {
      const pt = await findIntersection(parts[0], parts[1])
      if (pt) res = { coords: pt, approx: false }
    }
    if (!res) {
      const pt = await nominatim(`${expand(where)}, Toronto`)
      if (pt) res = { coords: pt, approx: false }
    }
    if (!res && parts.length === 2) { // just the first street: somewhere along it
      const pt = await nominatim(`${expand(parts[0])}, Toronto`)
      if (pt) res = { coords: pt, approx: true }
    }
  } catch (e) {
    console.warn('geocode failed', where, e)
    return null // not cached, so it's tried again later
  }
  remember(key, res)
  return res
}
