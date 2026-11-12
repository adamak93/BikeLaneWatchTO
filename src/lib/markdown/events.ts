/* An event file's settings → a SiteEvent. Ported from eventOf() in legacy/site/js/content/markdown.js.
 *
 * Settings: kind (the label, like "Ride" or "Talk"); icon (an emoji in the map pin); starts, ride
 * (optional), ends as "YYYY-MM-DD HH:MM" Toronto time; place; at (an intersection), or lat and lng, for
 * the map pin; link (where updates are posted); banner (shorter text for the banner). It shows until `ends`.
 */
import type { SiteEvent } from '../../types/event'
import { torontoToDate } from '../../utils/time'
import type { Section } from './types'

const WHEN = /^(\d{4}-\d{2}-\d{2})[ T](\d{1,2}:\d{2})$/

/** "2026-10-30 18:00" (Toronto time) → a Date, or null. */
export function toDate(v: string | undefined): Date | null {
  const m = WHEN.exec(String(v || '').trim())
  return m ? torontoToDate(m[1], m[2]) : null
}

/** "Walmer Rd & Lowther Ave" → ['Walmer Rd', 'Lowther Ave'], or null if it isn't two streets. */
export function streetsOf(at: string | undefined): [string, string] | null {
  const p = String(at || '').split(/\s+(?:&|and|at)\s+|\s*[&/]\s*/i).map((x) => x.trim()).filter(Boolean)
  return p.length === 2 ? [p[0], p[1]] : null
}

export const hasLatLng = (m: Record<string, string>) => m.lat !== undefined && m.lng !== undefined

/**
 * The event in a section's settings, or null if they're incomplete. `coords` is null until the `at`
 * intersection has been found on the map (see useEvents).
 */
export function eventOf(s: Section): SiteEvent | null {
  const m = s.meta
  const [starts, ride, ends] = [toDate(m.starts), m.ride ? toDate(m.ride) : null, toDate(m.ends)]
  const coords: [number, number] | null = hasLatLng(m) ? [Number(m.lat), Number(m.lng)] : null
  if (!starts || !ends || !m.place || !(coords ? coords.every(Number.isFinite) : streetsOf(m.at))) return null
  return {
    id: `event-${s.id}`,
    section: s.id,
    title: s.title,
    kind: String(m.kind || '').trim() || 'Event',
    icon: String(m.icon || '').trim() || null,
    starts,
    ride,
    ends,
    place: m.place,
    at: streetsOf(m.at),
    coords,
    link: m.link || null,
    banner: m.banner || s.title,
  }
}
