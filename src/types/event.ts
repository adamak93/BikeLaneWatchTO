/* An event from content/events/*.md (eventOf() in lib/markdown/events.ts), or one the site's account made on
 * atmo.rsvp (utils/accountEvent.ts). */
import type { Section } from '../lib/markdown'
import type { LatLng } from './geo'

export interface SiteEvent {
  id: string
  /** The section id on the landing page, for /#<section> links. */
  section: string
  title: string
  /** The label, like "Ride" or "Talk". */
  kind: string
  /** An emoji for the map pin and banner. */
  icon: string | null
  starts: Date
  /** When a ride sets off, if it's a ride. */
  ride: Date | null
  ends: Date
  place: string
  at: [string, string] | null
  coords: LatLng | null
  /** A street address to find the pin from, when there's no `at` (atmo.rsvp events). */
  address?: string | null
  link: string | null
  /** Short text for the banner across the top. */
  banner: string
}

/** An event with its file, for the full details on the landing page. */
export interface UpcomingEvent extends SiteEvent {
  content: Section
}
