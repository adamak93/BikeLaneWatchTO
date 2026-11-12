/* Reading a crew report's lines out of a post's text: what, where, heading, when, and a GPS spot.
 * Ported from parseFields() in site/js/shared/core.js.
 *
 * The report form writes posts like this, but people also type them by hand, so the labels are forgiving:
 *
 *   🚧 Crew removing lane #TOBikeLaneWatch
 *   Where: Bloor St W & Islington Ave
 *   Heading: East
 *   When: 2026-10-14 07:30
 *   GPS: 43.64468,-79.52345
 */
import type { LatLng } from '../../types/geo'
import { torontoToDate } from '../../utils/time'

/** Anything outside this isn't Toronto, so its coordinates are ignored. */
export const TORONTO_BOX = { s: 43.55, n: 43.9, w: -79.7, e: -79.05 }

export interface ReportFields {
  where: string | null
  heading: string | null
  what: string | null
  /** The "When:" time, read as Toronto time. Missing if there's no line or it isn't YYYY-MM-DD HH:MM. */
  when?: Date
  /** Missing if there are no coordinates in the text, or they're outside Toronto. */
  coords?: LatLng
}

/**
 * The value after a label at the start of a line, like "Where: Bloor & Spadina" → "Bloor & Spadina".
 * `labels` is a regex alternation ('where|location'). Allowed before the label: spaces and up to three
 * other characters (a bullet, or an emoji such as 📍, which counts as two here). Between label and value:
 * a colon, hyphen or en dash.
 */
function line(text: string, labels: string): string | null {
  const m = text.match(new RegExp(`(?:^|\\n)[^\\S\\n]*\\W{0,3}[^\\S\\n]*(?:${labels})[^\\S\\n]*[:\\-–][^\\S\\n]*(.+)`, 'i'))
  return m ? m[1].trim() : null
}

/** "43.64468,-79.52345", or an OpenStreetMap link (map=17/43.6/-79.5, or mlat=…&mlon=…). */
const GPS_PATTERNS = [
  /(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})/,
  /map=\d+\/(-?\d+\.\d+)\/(-?\d+\.\d+)/,
  /mlat=(-?\d+\.\d+)&mlon=(-?\d+\.\d+)/,
]

export function parseFields(text: string): ReportFields {
  const out: ReportFields = {
    where: line(text, 'where|location'),
    heading: line(text, 'heading to|heading|direction|next'),
    what: null,
  }

  // "What:", or the text after 🚧 on the first line (what the report form writes).
  const what = line(text, 'what') || text.match(/🚧\s*([^#\n]+)/)?.[1]
  out.what = what ? what.trim() : null

  const when = line(text, 'when|time|date')?.match(/(\d{4}-\d{2}-\d{2})[ T](\d{1,2}:\d{2})/)
  if (when) out.when = torontoToDate(when[1], when[2].padStart(5, '0'))

  for (const pattern of GPS_PATTERNS) {
    const g = text.match(pattern)
    if (!g) continue
    const lat = +g[1], lng = +g[2]
    const b = TORONTO_BOX
    if (lat >= b.s && lat <= b.n && lng >= b.w && lng <= b.e) out.coords = [lat, lng]
    break // only the first kind found counts, as before
  }
  return out
}
